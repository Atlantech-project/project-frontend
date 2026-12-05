<script setup>
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlIcon from '@/components/AtlIcon.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import { inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, toApiError } from '@/api/errors'
import {
  SCHEDULES_PATH,
  addDays,
  entriesBody,
  entryErrors,
  entryForm,
  isoDate,
  listShifts,
  pilots,
  rangeError,
  scheduleParams,
  schedules,
  shiftLabel,
} from './pilots'

defineProps({
  canManage: { type: Boolean, default: false },
})

const i18n = useI18n()
const { t, te } = i18n
const queryClient = useQueryClient()

// The week from today, in the port's (the browser's) local dates.
const today = isoDate(new Date())
const range = reactive({ from: today, to: addDays(today, 6), pilot: '', shift: '' })
const badRange = computed(() => rangeError(range.from, range.to))

const { data: shifts } = useQuery({ queryKey: ['/port-shifts', 'options'], queryFn: listShifts })
const activeShifts = computed(() => (shifts.value ?? []).filter((s) => s.is_active))
const { data: roster } = useQuery({
  queryKey: ['/pilots', 'list', 'options'],
  queryFn: () => pilots.list({ per_page: 100 }),
})
const activePilots = computed(() => (roster.value?.items ?? []).filter((p) => p.is_active))

const params = computed(() => scheduleParams(range))
const {
  data: entries,
  isPending,
  isError,
  error,
  isFetching,
  refetch,
} = useQuery({
  queryKey: computed(() => [SCHEDULES_PATH, 'list', params.value]),
  queryFn: () => schedules.list(params.value),
  enabled: computed(() => !badRange.value),
})

// Entries grouped by date, in the API's order (date, shift start, id).
const days = computed(() => {
  const groups = []
  for (const entry of entries.value ?? []) {
    const last = groups.at(-1)
    if (last?.date === entry.shift_date) last.entries.push(entry)
    else groups.push({ date: entry.shift_date, entries: [entry] })
  }
  return groups
})
const dayLabel = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat(i18n.locale.value, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d))
}

const notice = ref('')
const pageError = ref('')
const readOnly = ref(false)
const invalidate = () => queryClient.invalidateQueries({ queryKey: [SCHEDULES_PATH] })

// ---- Add entries ----
const open = ref(false)
const form = reactive(entryForm())
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const errorCount = computed(() => Object.keys(errors.value).length)

function start() {
  Object.assign(form, entryForm(), { shift_date: today })
  errors.value = {}
  formError.value = ''
  notice.value = ''
  open.value = true
}

// 422 is on entries.N.field; show the first refusal on its field of the form.
function batchErrors(problem) {
  const found = {}
  for (const [path, list] of Object.entries(problem.fieldErrors)) {
    const field = path.split('.').at(-1)
    const key = list?.[0]
    if (!found[field]) found[field] = key && te(key) ? t(key) : t('validation.invalid')
  }
  return found
}

async function save() {
  formError.value = ''
  const found = entryErrors(form, today)
  errors.value = Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
  if (errorCount.value) return
  saving.value = true
  try {
    const added = await schedules.add(entriesBody(form))
    open.value = false
    notice.value = t('pilots.schedule.added', added.length)
    invalidate()
  } catch (err) {
    const problem = toApiError(err)
    if (problem.code === 'LICENSE_READ_ONLY') {
      open.value = false
      readOnly.value = true
    } else if (problem.isValidation) {
      errors.value = batchErrors(problem)
      if (!errorCount.value) formError.value = errorMessage(problem, i18n)
    } else formError.value = errorMessage(problem, i18n)
  } finally {
    saving.value = false
  }
}

// ---- Remove one future entry ----
const removing = ref(null)
async function remove(entry) {
  notice.value = ''
  pageError.value = ''
  removing.value = entry.id
  try {
    await schedules.remove(entry.id)
    notice.value = t('pilots.schedule.removed', { name: entry.name, date: entry.shift_date })
    invalidate()
  } catch (err) {
    const problem = toApiError(err)
    if (problem.code === 'LICENSE_READ_ONLY') readOnly.value = true
    else {
      const key = problem.fieldErrors.shift_date?.[0]
      pageError.value = key && te(key) ? t(key) : errorMessage(problem, i18n)
    }
  } finally {
    removing.value = null
  }
}

const selectClass = (invalid = false) => [...inputClasses({ invalid }), 'appearance-none pe-8']
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-43 Schedule tab (FE-066), Figma "Edit availability and shift": the pilots' shifts by
     date. The API schedules whole port shifts (no free start and end times); the Pilotage
     Manager adds a pilot to a shift for one or more days and removes future entries. -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('pilots.schedule.intro') }}</p>
      <AtlButton v-if="canManage" :disabled="readOnly" @click="start">
        <AppIcon name="plus" />
        {{ t('pilots.schedule.add') }}
      </AtlButton>
    </div>

    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="pageError" tone="danger" live="assertive">{{ pageError }}</AtlAlert>
    <AtlAlert v-else-if="notice" tone="success">{{ notice }}</AtlAlert>

    <form class="flex flex-wrap items-start gap-3" @submit.prevent>
      <div class="w-[180px]">
        <AtlInput
          id="schedule-from"
          v-model="range.from"
          type="date"
          :label="t('pilots.schedule.from')"
          :error="badRange ? t(badRange) : ''"
        />
      </div>
      <div class="w-[180px]">
        <AtlInput
          id="schedule-to"
          v-model="range.to"
          type="date"
          :label="t('pilots.schedule.to')"
        />
      </div>
      <div class="w-[240px]">
        <AtlField id="schedule-pilot" :label="t('pilots.schedule.pilot')">
          <div class="relative">
            <select id="schedule-pilot" v-model="range.pilot" :class="selectClass()">
              <option value="">{{ t('pilots.schedule.allPilots') }}</option>
              <option v-for="p in roster?.items ?? []" :key="p.id" :value="p.id">
                {{ p.name }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
      </div>
      <div class="w-[220px]">
        <AtlField id="schedule-shift" :label="t('pilots.schedule.shift')">
          <div class="relative">
            <select id="schedule-shift" v-model="range.shift" :class="selectClass()">
              <option value="">{{ t('pilots.schedule.allShifts') }}</option>
              <option v-for="s in shifts ?? []" :key="s.id" :value="s.id">
                {{ shiftLabel(s) }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
      </div>
    </form>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-11 items-center px-4">
        <h2 class="type-strong-m text-fg">{{ t('pilots.schedule.title') }}</h2>
      </header>
      <div v-if="badRange" class="border-t border-edge px-4 py-5 text-fg-muted">
        {{ t('pilots.schedule.fixRange') }}
      </div>
      <div v-else-if="isPending" class="border-t border-edge"><AtlLoadingState /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('pilots.schedule.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!days.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t('pilots.schedule.empty.title')"
          :message="t('pilots.schedule.empty.body')"
        />
      </div>
      <div v-else class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
        <table class="w-full min-w-[760px] text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-11">
              <th
                v-for="column in ['date', 'shift', 'pilot', ...(canManage ? ['actions'] : [])]"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s text-fg"
              >
                {{ t(`pilots.schedule.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-for="day in days" :key="day.date">
              <tr
                v-for="(entry, i) in day.entries"
                :key="entry.id"
                class="h-12 border-b border-edge last:border-0"
              >
                <th
                  v-if="i === 0"
                  scope="rowgroup"
                  :rowspan="day.entries.length"
                  class="border-e border-edge px-4 text-start align-top py-3 type-strong-s text-fg"
                >
                  {{ dayLabel(day.date) }}
                </th>
                <td class="px-4 type-body-s text-fg">
                  <span dir="ltr">{{ shiftLabel(entry.port_shift) }}</span>
                </td>
                <td class="px-4 type-body-s text-fg">
                  {{ entry.name }}
                  <span v-if="!entry.is_active" class="type-caption text-fg-muted">
                    · {{ t('status.INACTIVE') }}
                  </span>
                </td>
                <td v-if="canManage" class="px-4">
                  <button
                    v-if="entry.shift_date >= today"
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly || removing === entry.id"
                    :aria-label="
                      t('pilots.schedule.removeRow', { name: entry.name, date: entry.shift_date })
                    "
                    @click="remove(entry)"
                  >
                    <AppIcon name="trash" />
                    {{ t('pilots.schedule.remove') }}
                  </button>
                  <span v-else class="type-caption text-fg-muted">{{
                    t('pilots.schedule.past')
                  }}</span>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>

    <AtlDialog v-model:visible="open" :title="t('pilots.schedule.addTitle')">
      <form id="entry-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <AtlAlert
          v-if="errorCount"
          tone="info"
          live="assertive"
          :title="t('form.invalid.title', errorCount)"
        >
          {{ t('form.invalid.body') }}
        </AtlAlert>
        <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
        <AtlField id="entry-pilot" :label="t('pilots.schedule.pilot')" :error="errors.user_id">
          <div class="relative">
            <select id="entry-pilot" v-model="form.user_id" :class="selectClass(!!errors.user_id)">
              <option value="" disabled>{{ t('pilots.schedule.choosePilot') }}</option>
              <option v-for="p in activePilots" :key="p.id" :value="p.id">
                {{ p.name }} · {{ t(`pilots.ranks.${p.pilot_rank}`) }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
        <AtlField
          id="entry-shift"
          :label="t('pilots.schedule.shift')"
          :error="errors.port_shift_id"
        >
          <div class="relative">
            <select
              id="entry-shift"
              v-model="form.port_shift_id"
              :class="selectClass(!!errors.port_shift_id)"
            >
              <option value="" disabled>{{ t('pilots.schedule.chooseShift') }}</option>
              <option v-for="s in activeShifts" :key="s.id" :value="s.id">
                {{ shiftLabel(s) }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AtlInput
            id="entry-date"
            v-model="form.shift_date"
            type="date"
            :min="today"
            :label="t('pilots.schedule.firstDay')"
            :error="errors.shift_date"
          />
          <AtlInput
            id="entry-days"
            v-model="form.days"
            inputmode="numeric"
            :label="t('pilots.schedule.days')"
            :hint="t('pilots.schedule.daysHint')"
            :error="errors.days"
            dir="ltr"
          />
        </div>
      </form>
      <template #footer>
        <AtlButton variant="secondary" :label="t('pilots.form.cancel')" @click="open = false" />
        <AtlButton type="submit" form="entry-form" :loading="saving">
          <AppIcon name="plus" />
          {{ t('pilots.schedule.save') }}
        </AtlButton>
      </template>
    </AtlDialog>
  </div>
</template>
