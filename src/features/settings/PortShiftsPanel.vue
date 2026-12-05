<script setup>
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { resourceKeys, useResourceList } from '@/composables/useResource'
import { endsNextDay, portShifts, shiftBody, shiftErrors, shiftForm } from './settings'

const i18n = useI18n()
const { t } = i18n
const queryClient = useQueryClient()
const keys = resourceKeys(portShifts.path)

const { items, isPending, isError, error, refetch, isFetching } = useResourceList(portShifts, {
  per_page: 100,
})
const shifts = computed(() =>
  [...items.value].sort((a, b) => a.start_time.localeCompare(b.start_time)),
)

const notice = ref('')
const pageError = ref('')
const readOnly = ref(false)

// The create / edit dialog. `editing` is the shift being changed, or null for a new one.
const open = ref(false)
const editing = ref(null)
const form = reactive(shiftForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const errorCount = computed(() => Object.keys(errors.value).length)

function start(shift) {
  editing.value = shift
  Object.assign(form, shiftForm(shift))
  errors.value = {}
  formError.value = ''
  notice.value = ''
  open.value = true
}

function refused(err, { inDialog }) {
  const problem = toApiError(err)
  if (problem.isConflict) {
    open.value = false
    conflict.value = true
  } else if (problem.code === 'LICENSE_READ_ONLY') {
    open.value = false
    readOnly.value = true
  } else if (problem.isValidation && inDialog) {
    errors.value = fieldMessages(problem, i18n)
    if (!errorCount.value) formError.value = errorMessage(problem, i18n)
  } else if (inDialog) formError.value = errorMessage(problem, i18n)
  else pageError.value = errorMessage(problem, i18n)
}

function done(record, key) {
  queryClient.invalidateQueries({ queryKey: keys.lists })
  notice.value = t(key, { name: record.name })
}

async function save() {
  formError.value = ''
  errors.value = Object.fromEntries(
    Object.entries(shiftErrors(form)).map(([field, key]) => [field, t(key)]),
  )
  if (errorCount.value) return
  saving.value = true
  try {
    const shift = editing.value
    const record = shift
      ? await portShifts.update(shift.id, { ...shiftBody(form), version: shift.version })
      : await portShifts.create(shiftBody(form))
    open.value = false
    done(record, 'settings.shifts.saved')
  } catch (err) {
    refused(err, { inDialog: true })
  } finally {
    saving.value = false
  }
}

const toggling = ref(null)
async function toggle(shift) {
  pageError.value = ''
  notice.value = ''
  toggling.value = shift.id
  try {
    const record = await portShifts.update(shift.id, {
      is_active: !shift.is_active,
      version: shift.version,
    })
    done(record, record.is_active ? 'settings.shifts.activated' : 'settings.shifts.deactivated')
  } catch (err) {
    refused(err, { inDialog: false })
  } finally {
    toggling.value = null
  }
}

// 409: someone else changed the shift first. Reload shows the latest list.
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

const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-62 Port shifts tab (FE-051), Figma "P-62 / Operational Settings / Port shifts": the
     port's working shifts. The API also lets the Port Admin add, edit and deactivate them; the
     Figma "Days" column has no API field, so it is left out. -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('settings.shifts.intro') }}</p>
      <AtlButton :disabled="readOnly" @click="start(null)">
        <AppIcon name="plus" />
        {{ t('settings.shifts.add') }}
      </AtlButton>
    </div>

    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="pageError" tone="danger" live="assertive">{{ pageError }}</AtlAlert>
    <AtlAlert v-else-if="notice" tone="success">{{ notice }}</AtlAlert>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-11 items-center px-4">
        <h2 class="type-strong-m text-fg">{{ t('settings.shifts.title') }}</h2>
      </header>
      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState :rows="4" /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('settings.shifts.loadError')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!shifts.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t('settings.shifts.empty.title')"
          :message="t('settings.shifts.empty.body')"
        />
      </div>
      <div v-else class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
        <table class="w-full min-w-[760px] text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-11">
              <th
                v-for="column in ['code', 'name', 'start', 'end', 'status', 'actions']"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s text-fg"
              >
                {{ t(`settings.shifts.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="shift in shifts"
              :key="shift.id"
              class="h-13 border-b border-edge last:border-0"
            >
              <td class="px-4 type-mono text-fg">{{ shift.code }}</td>
              <td class="px-4 type-strong-s text-fg">{{ shift.name }}</td>
              <td class="px-4 type-body-s text-fg" dir="ltr">{{ shift.start_time }}</td>
              <td class="px-4 type-body-s text-fg">
                <span dir="ltr">{{ shift.end_time }}</span>
                <span v-if="shift.ends_next_day" class="type-caption text-fg-muted">
                  · {{ t('settings.shifts.nextDay') }}
                </span>
              </td>
              <td class="px-4">
                <AtlStatusBadge :value="shift.is_active ? 'ACTIVE' : 'INACTIVE'" />
              </td>
              <td class="px-4">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly"
                    :aria-label="t('settings.shifts.editRow', { name: shift.name })"
                    @click="start(shift)"
                  >
                    <AppIcon name="pencil" />
                    {{ t('settings.shifts.edit') }}
                  </button>
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly || toggling === shift.id"
                    :aria-label="
                      t(
                        shift.is_active
                          ? 'settings.shifts.deactivateRow'
                          : 'settings.shifts.activateRow',
                        { name: shift.name },
                      )
                    "
                    @click="toggle(shift)"
                  >
                    <AppIcon :name="shift.is_active ? 'ban' : 'check'" />
                    {{
                      t(shift.is_active ? 'settings.shifts.deactivate' : 'settings.shifts.activate')
                    }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <p class="type-caption text-fg-muted">{{ t('settings.shifts.rules') }}</p>

    <AtlDialog
      v-model:visible="open"
      :title="editing ? t('settings.shifts.editTitle') : t('settings.shifts.newTitle')"
    >
      <form id="shift-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <AtlAlert
          v-if="errorCount"
          tone="info"
          live="assertive"
          :title="t('form.invalid.title', errorCount)"
        >
          {{ t('form.invalid.body') }}
        </AtlAlert>
        <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
          <AtlInput
            id="shift-code"
            v-model="form.code"
            :label="t('settings.shifts.form.code')"
            :error="errors.code"
            class="font-mono"
            maxlength="20"
            autocomplete="off"
            autocapitalize="characters"
          />
          <AtlInput
            id="shift-name"
            v-model="form.name"
            :label="t('settings.shifts.form.name')"
            :error="errors.name"
            maxlength="60"
            autocomplete="off"
          />
          <AtlInput
            id="shift-start"
            v-model="form.start_time"
            type="time"
            :label="t('settings.shifts.form.start')"
            :error="errors.start_time"
            dir="ltr"
          />
          <AtlInput
            id="shift-end"
            v-model="form.end_time"
            type="time"
            :label="t('settings.shifts.form.end')"
            :hint="endsNextDay(form) ? t('settings.shifts.form.nextDayHint') : ''"
            :error="errors.end_time"
            dir="ltr"
          />
        </div>
      </form>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('settings.shifts.form.cancel')"
          @click="open = false"
        />
        <AtlButton type="submit" form="shift-form" :loading="saving">
          <AppIcon name="save" />
          {{ t('settings.shifts.form.save') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('settings.shifts.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
