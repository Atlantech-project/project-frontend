<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlIcon from '@/components/AtlIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { describedBy, inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { resourceKeys, useResourceList } from '@/composables/useResource'
import {
  RANKS,
  RANK_FILTERS,
  STATUS_FILTERS,
  SCHEDULES_PATH,
  createBody,
  isoDate,
  pilotErrors,
  pilotForm,
  pilotParams,
  pilots,
  schedules,
  shiftLabel,
  updateBody,
} from './pilots'

const props = defineProps({
  /** the Pilotage Manager changes the roster; the Pilotage Officer only reads it */
  canManage: { type: Boolean, default: false },
})

const i18n = useI18n()
const { t } = i18n
const queryClient = useQueryClient()
const keys = resourceKeys(pilots.path)

const filters = reactive({ q: '', rank: '', status: '' })
const search = ref('')
let searchTimer
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (filters.q = value), 300)
})
const filtered = computed(() => !!filters.q.trim() || !!filters.rank || !!filters.status)
function clearFilters() {
  search.value = ''
  Object.assign(filters, { q: '', rank: '', status: '' })
}

const params = computed(() => pilotParams(filters))
const { items, meta, isPending, isError, error, isFetching, refetch } = useResourceList(
  pilots,
  params,
)
const total = computed(() => meta.value?.total ?? items.value.length)

// Today's shift of each pilot, from today's schedule.
const today = isoDate(new Date())
const { data: todayEntries } = useQuery({
  queryKey: [SCHEDULES_PATH, 'list', { from: today, to: today }],
  queryFn: () => schedules.list({ from: today, to: today }),
})
const todayShift = computed(() => {
  const byPilot = {}
  for (const entry of todayEntries.value ?? [])
    (byPilot[entry.user_id] ??= []).push(shiftLabel(entry.port_shift))
  return byPilot
})

const notice = ref('')
const pageError = ref('')
const readOnly = ref(false)

// ---- Add / edit dialog ----
const open = ref(false)
const editing = ref(null)
const form = reactive(pilotForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const errorCount = computed(() => Object.keys(errors.value).length)
const created = ref(null)

function start(pilot) {
  editing.value = pilot
  Object.assign(form, pilotForm(pilot))
  errors.value = {}
  formError.value = ''
  notice.value = ''
  open.value = true
}

function refused(err, inDialog) {
  const problem = toApiError(err)
  if (problem.isConflict) {
    open.value = false
    confirmOpen.value = false
    conflict.value = true
  } else if (problem.code === 'LICENSE_READ_ONLY') {
    open.value = false
    confirmOpen.value = false
    readOnly.value = true
  } else if (problem.isValidation && inDialog) {
    errors.value = fieldMessages(problem, i18n)
    if (!errorCount.value) formError.value = errorMessage(problem, i18n)
  } else if (inDialog) formError.value = errorMessage(problem, i18n)
  else {
    confirmOpen.value = false
    pageError.value = errorMessage(problem, i18n)
  }
}

function keep() {
  queryClient.invalidateQueries({ queryKey: keys.lists })
}

async function save() {
  formError.value = ''
  const found = pilotErrors(form, { isNew: !editing.value })
  errors.value = Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
  if (errorCount.value) return
  saving.value = true
  try {
    if (editing.value) {
      const record = await pilots.update(editing.value.id, updateBody(form, editing.value.version))
      notice.value = t('pilots.saved', { name: record.name })
    } else {
      created.value = await pilots.create(createBody(form))
    }
    open.value = false
    keep()
  } catch (err) {
    refused(err, true)
  } finally {
    saving.value = false
  }
}

// ---- Activate / deactivate. Deactivating asks first. ----
const confirmOpen = ref(false)
const target = ref(null)
const toggling = ref(null)

function toggle(pilot) {
  pageError.value = ''
  notice.value = ''
  target.value = pilot
  if (pilot.is_active) confirmOpen.value = true
  else setActive(pilot)
}

async function setActive(pilot) {
  toggling.value = pilot.id
  try {
    const record = await pilots.setActive(pilot.id, !pilot.is_active, pilot.version)
    confirmOpen.value = false
    notice.value = t(record.is_active ? 'pilots.activated' : 'pilots.deactivated', {
      name: record.name,
    })
    keep()
  } catch (err) {
    refused(err, false)
  } finally {
    toggling.value = null
  }
}

// 409: someone else changed the pilot first. Reload shows the latest list.
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    await refetch()
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

const selectClass = [...inputClasses(), 'appearance-none pe-8']
const rankSelectClass = computed(() => [
  ...inputClasses({ invalid: !!errors.value.pilot_rank }),
  'appearance-none pe-8',
])
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
const columns = computed(() => [
  'name',
  'rank',
  'phone',
  'today',
  'status',
  ...(props.canManage ? ['actions'] : []),
])
</script>

<!-- P-43 Pilots tab (FE-066), Figma "P-43 / Pilot Roster & Availability": the Marine Pilots
     with their rank, phone, today's shift and status; Add Pilot, Edit (name, phone, rank) and
     Activate/Deactivate for the Pilotage Manager. Availability from assignments has no API yet,
     so the row shows today's scheduled shift. -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('pilots.intro') }}</p>
      <AtlButton v-if="canManage" :disabled="readOnly" @click="start(null)">
        <AppIcon name="plus" />
        {{ t('pilots.add') }}
      </AtlButton>
    </div>

    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="pageError" tone="danger" live="assertive">{{ pageError }}</AtlAlert>
    <AtlAlert v-else-if="notice" tone="success">{{ notice }}</AtlAlert>

    <form class="flex flex-wrap items-start gap-3" role="search" @submit.prevent>
      <div class="w-[300px]">
        <AtlInput
          v-model="search"
          type="search"
          :label="t('pilots.filters.search')"
          :placeholder="t('pilots.filters.searchPlaceholder')"
        />
      </div>
      <div class="w-[220px]">
        <AtlField id="pilots-rank" :label="t('pilots.filters.rank')">
          <div class="relative">
            <select id="pilots-rank" v-model="filters.rank" :class="selectClass">
              <option v-for="value in RANK_FILTERS" :key="value" :value="value">
                {{ value ? t(`pilots.ranks.${value}`) : t('pilots.filters.allRanks') }}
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
      <div class="w-[200px]">
        <AtlField id="pilots-status" :label="t('pilots.filters.status')">
          <div class="relative">
            <select id="pilots-status" v-model="filters.status" :class="selectClass">
              <option v-for="value in STATUS_FILTERS" :key="value" :value="value">
                {{ t(`pilots.filters.statuses.${value || 'all'}`) }}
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
      <header class="flex h-11 items-center justify-between gap-3 px-4">
        <h2 class="type-strong-m text-fg">{{ t('pilots.table.title') }}</h2>
        <p v-if="total" class="type-caption text-fg-muted" aria-live="polite">
          {{ t('pilots.table.count', total) }}
        </p>
      </header>
      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('pilots.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'pilots.empty.filteredTitle' : 'pilots.empty.title')"
          :message="t(filtered ? 'pilots.empty.filteredBody' : 'pilots.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('pilots.empty.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <div v-else class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
        <table class="w-full min-w-[900px] text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-11">
              <th
                v-for="column in columns"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s text-fg"
              >
                {{ t(`pilots.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="pilot in items"
              :key="pilot.id"
              class="h-14 border-b border-edge last:border-0"
            >
              <td class="px-4">
                <p class="type-strong-s text-fg">{{ pilot.name }}</p>
                <p class="type-mono text-xs text-fg-muted">{{ pilot.username }}</p>
              </td>
              <td class="px-4 type-body-s text-fg">{{ t(`pilots.ranks.${pilot.pilot_rank}`) }}</td>
              <td class="px-4 type-body-s text-fg">
                <span v-if="pilot.phone" dir="ltr">{{ pilot.phone }}</span>
                <span v-else class="text-fg-muted">—</span>
              </td>
              <td class="px-4 type-body-s text-fg">
                <template v-if="todayShift[pilot.id]">
                  <p v-for="label in todayShift[pilot.id]" :key="label">{{ label }}</p>
                </template>
                <span v-else class="text-fg-muted">{{ t('pilots.table.offToday') }}</span>
              </td>
              <td class="px-4">
                <AtlStatusBadge :value="pilot.is_active ? 'ACTIVE' : 'INACTIVE'" />
              </td>
              <td v-if="canManage" class="px-4">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly"
                    :aria-label="t('pilots.table.editRow', { name: pilot.name })"
                    @click="start(pilot)"
                  >
                    <AppIcon name="pencil" />
                    {{ t('pilots.table.edit') }}
                  </button>
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly || toggling === pilot.id"
                    :aria-label="
                      t(
                        pilot.is_active ? 'pilots.table.deactivateRow' : 'pilots.table.activateRow',
                        {
                          name: pilot.name,
                        },
                      )
                    "
                    @click="toggle(pilot)"
                  >
                    <AppIcon :name="pilot.is_active ? 'ban' : 'check'" />
                    {{ t(pilot.is_active ? 'pilots.table.deactivate' : 'pilots.table.activate') }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <AtlDialog
      v-model:visible="open"
      :title="editing ? t('pilots.form.editTitle') : t('pilots.form.newTitle')"
    >
      <form id="pilot-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <AtlAlert
          v-if="errorCount"
          tone="info"
          live="assertive"
          :title="t('form.invalid.title', errorCount)"
        >
          {{ t('form.invalid.body') }}
        </AtlAlert>
        <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
        <AtlInput
          id="pilot-name"
          v-model="form.name"
          :label="t('pilots.form.name')"
          :error="errors.name"
          maxlength="120"
          autocomplete="off"
        />
        <AtlInput
          id="pilot-username"
          v-model="form.username"
          :label="t('pilots.form.username')"
          :hint="editing ? t('pilots.form.usernameFixed') : t('pilots.form.usernameHint')"
          :error="errors.username"
          :disabled="!!editing"
          class="font-mono"
          maxlength="50"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
        />
        <AtlInput
          id="pilot-phone"
          v-model="form.phone"
          type="tel"
          :label="t('pilots.form.phone')"
          :hint="t('pilots.form.optional')"
          :error="errors.phone"
          maxlength="30"
          dir="ltr"
          autocomplete="off"
        />
        <AtlField
          id="pilot-rank"
          :label="t('pilots.form.rank')"
          :hint="t('pilots.form.rankHint')"
          :error="errors.pilot_rank"
        >
          <div class="relative">
            <select
              id="pilot-rank"
              v-model="form.pilot_rank"
              :class="rankSelectClass"
              :aria-describedby="
                describedBy('pilot-rank', {
                  error: errors.pilot_rank,
                  hint: t('pilots.form.rankHint'),
                })
              "
            >
              <option value="" disabled>{{ t('pilots.form.rankPlaceholder') }}</option>
              <option v-for="rank in RANKS" :key="rank" :value="rank">
                {{ t(`pilots.ranks.${rank}`) }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
        <AtlAlert v-if="editing" tone="warning" :title="t('pilots.form.plansTitle')">
          {{ t('pilots.form.plansBody') }}
        </AtlAlert>
      </form>
      <template #footer>
        <AtlButton variant="secondary" :label="t('pilots.form.cancel')" @click="open = false" />
        <AtlButton type="submit" form="pilot-form" :loading="saving">
          <AppIcon :name="editing ? 'save' : 'plus'" />
          {{ editing ? t('pilots.form.save') : t('pilots.form.create') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlDialog :visible="!!created" :title="t('pilots.created.title')" :closable="false">
      <template v-if="created">
        <div class="flex flex-col border border-edge bg-subtle px-3 py-2.5 type-strong-m">
          <span>{{ created.name }} · {{ created.username }}</span>
          <span>{{ t(`pilots.ranks.${created.pilot_rank}`) }}</span>
        </div>
        <p>
          {{ t('pilots.created.password') }}
          <code
            class="rounded-control bg-subtle px-1.5 py-0.5 font-mono type-strong-m"
            data-testid="one-time-password"
            >{{ created.one_time_password }}</code
          >
        </p>
        <p>{{ t('pilots.created.hint') }}</p>
      </template>
      <template #footer>
        <AtlButton :label="t('pilots.created.done')" @click="created = null" />
      </template>
    </AtlDialog>

    <AtlDialog
      v-model:visible="confirmOpen"
      :title="t('pilots.confirm.title', { name: target?.name ?? '' })"
    >
      <AtlAlert tone="warning" :title="t('pilots.confirm.impactTitle')">
        {{ t('pilots.confirm.impact') }}
      </AtlAlert>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('pilots.confirm.cancel')"
          @click="confirmOpen = false"
        />
        <AtlButton :loading="toggling != null" @click="setActive(target)">
          <AppIcon name="ban" />
          {{ t('pilots.confirm.button') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('pilots.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
