<script setup>
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlSelect from '@/components/ui/AtlSelect.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage, toApiError } from '@/api/errors'
import { ROLES } from '@/app/roles'
import { useToast } from '@/composables/useToast'
import { requestForms } from '@/features/berthing/requestForm'
import { isoDate } from '@/features/pilots/pilots'
import { useSessionStore } from '@/stores/session'
import {
  periodState,
  profileBody,
  profileErrors,
  profileForm,
  profiles,
  profilesPath,
} from './productivity'

const i18n = useI18n()
const { t, te } = i18n
const session = useSessionStore()
const toast = useToast()
const queryClient = useQueryClient()

const terminalId = computed(() => session.user?.terminal_ids?.[0] ?? null)
const canManage = computed(() => session.role === ROLES.TERMINAL_ADMIN)
const key = computed(() => [profilesPath(terminalId.value), 'list'])
const today = isoDate(new Date())

const { data, isPending, isError, error, isFetching, refetch } = useQuery({
  queryKey: key,
  queryFn: () => profiles.list(terminalId.value),
  enabled: computed(() => terminalId.value != null),
})
const rows = computed(() => data.value ?? [])

// Vessel type names from GET /vessel-types (port-api 1.30.0); a type the list doesn't hold
// shows its id.
const { data: vesselTypes } = useQuery({
  queryKey: ['/vessel-types'],
  queryFn: requestForms.vesselTypes,
  staleTime: 5 * 60_000,
})
const typeNames = computed(() => new Map((vesselTypes.value ?? []).map((v) => [v.id, v.name])))
const vesselTypeOf = (p) =>
  p.vessel_type_id == null
    ? t('equipment.productivity.default')
    : (typeNames.value.get(p.vessel_type_id) ??
      t('equipment.productivity.vesselType', { id: p.vessel_type_id }))
const typeOptions = computed(() => [
  { value: 'DEFAULT', label: t('equipment.productivity.default') },
  ...(vesselTypes.value ?? []).map((v) => ({ value: v.id, label: v.name })),
])
// A new profile's vessel type; an existing profile keeps its own.
const newType = ref('DEFAULT')
const chosenType = () =>
  editing.value
    ? (editing.value.vessel_type_id ?? null)
    : newType.value === 'DEFAULT'
      ? null
      : newType.value
const dateOf = (iso) => {
  if (!iso) return null
  const [y, m, d] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat(i18n.locale.value, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d))
}
const STATE_BADGE = { CURRENT: 'ACTIVE', UPCOMING: 'UPCOMING', ENDED: 'EXPIRED' }

const readOnly = ref(false)
const open = ref(false)
const editing = ref(null)
const form = reactive(profileForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const errorCount = computed(() => Object.keys(errors.value).length)

function start(profile) {
  editing.value = profile
  Object.assign(form, profileForm(profile))
  if (!profile) {
    form.valid_from = today
    newType.value = 'DEFAULT'
  }
  errors.value = {}
  formError.value = ''
  open.value = true
}

async function save() {
  formError.value = ''
  const found = profileErrors(form, {
    vesselTypeId: chosenType(),
    others: rows.value,
    selfId: editing.value?.id ?? null,
  })
  errors.value = Object.fromEntries(Object.entries(found).map(([k, msg]) => [k, t(msg)]))
  if (errorCount.value) return
  saving.value = true
  try {
    if (editing.value)
      await profiles.update(terminalId.value, editing.value.id, {
        ...profileBody(form),
        version: editing.value.version,
      })
    else
      await profiles.create(terminalId.value, {
        ...profileBody(form),
        vessel_type_id: chosenType(),
      })
    open.value = false
    toast.success(t('equipment.productivity.saved'))
    queryClient.invalidateQueries({ queryKey: key.value })
  } catch (err) {
    const problem = toApiError(err)
    if (problem.code === 'VERSION_CONFLICT') {
      open.value = false
      conflict.value = true
    } else if (problem.code === 'LICENSE_READ_ONLY') {
      open.value = false
      readOnly.value = true
    } else if (problem.isValidation) {
      const found = {}
      for (const [field, list] of Object.entries(problem.fieldErrors ?? {})) {
        const message = list?.[0]
        found[field] = message && te(message) ? t(message) : t('validation.invalid')
      }
      errors.value = found
      if (!errorCount.value) formError.value = errorMessage(problem, i18n)
    } else formError.value = errorMessage(problem, i18n)
  } finally {
    saving.value = false
  }
}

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

const columns = computed(() => [
  'vesselType',
  'rate',
  'overhead',
  'from',
  'to',
  'state',
  ...(canManage.value ? ['actions'] : []),
])
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-48 Productivity profiles tab (FE-073), Figma "P-48 / Equipment & Cranes / Productivity
     profiles": the planning rate in moves per hour and the fixed overhead, per period. The API
     keys a profile by vessel type (null = the terminal's default), not by equipment as in Figma;
     with no vessel type list yet, new profiles are default ones. Never deleted: close the
     period with "Valid to". -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('equipment.productivity.intro') }}</p>
      <AtlButton v-if="canManage && terminalId != null" :disabled="readOnly" @click="start(null)">
        <AppIcon name="plus" />
        {{ t('equipment.productivity.add') }}
      </AtlButton>
    </div>
    <p class="type-body-s text-fg-muted">{{ t('equipment.productivity.rule') }}</p>

    <AtlAlert v-if="terminalId == null" tone="warning" :title="t('equipment.noTerminal.title')">
      {{ t('equipment.noTerminal.body') }}
    </AtlAlert>
    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>

    <section
      v-if="terminalId != null"
      class="overflow-hidden rounded-control border border-edge bg-card"
    >
      <header class="flex h-11 items-center px-4">
        <h2 class="type-strong-m text-fg">{{ t('equipment.productivity.title') }}</h2>
      </header>
      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState :rows="4" /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('equipment.productivity.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!rows.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t('equipment.productivity.empty.title')"
          :message="t('equipment.productivity.empty.body')"
        />
      </div>
      <div v-else class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
        <table class="w-full min-w-[820px] text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-11">
              <th
                v-for="column in columns"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
              >
                {{ t(`equipment.productivity.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="profile in rows"
              :key="profile.id"
              class="h-12 border-b border-edge last:border-0"
              :data-profile="profile.id"
            >
              <td class="px-4 type-strong-s text-fg">{{ vesselTypeOf(profile) }}</td>
              <td class="px-4 type-body-s text-fg">
                {{ t('equipment.productivity.rateValue', { value: profile.productivity_rate }) }}
              </td>
              <td class="px-4 type-body-s text-fg">
                {{
                  t('equipment.productivity.minutes', {
                    value: profile.fixed_overhead_minutes,
                  })
                }}
              </td>
              <td class="px-4 type-body-s whitespace-nowrap text-fg">
                {{ dateOf(profile.valid_from) }}
              </td>
              <td class="px-4 type-body-s whitespace-nowrap text-fg">
                {{ dateOf(profile.valid_to) ?? t('equipment.productivity.open') }}
              </td>
              <td class="px-4">
                <AtlStatusBadge
                  :value="STATE_BADGE[periodState(profile, today)]"
                  :text="t(`equipment.productivity.states.${periodState(profile, today)}`)"
                />
              </td>
              <td v-if="canManage" class="px-4">
                <button
                  type="button"
                  :class="rowButton"
                  :disabled="readOnly"
                  :aria-label="t('equipment.productivity.editRow', { name: vesselTypeOf(profile) })"
                  @click="start(profile)"
                >
                  <AppIcon name="pencil" />
                  {{ t('equipment.table.edit') }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <AtlDialog
      v-model:visible="open"
      :title="
        editing
          ? t('equipment.productivity.editTitle', { name: vesselTypeOf(editing) })
          : t('equipment.productivity.add')
      "
    >
      <form id="profile-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <AtlAlert
          v-if="errorCount"
          tone="info"
          live="assertive"
          :title="t('form.invalid.title', errorCount)"
        >
          {{ t('form.invalid.body') }}
        </AtlAlert>
        <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
        <p v-if="editing" class="type-body-s text-fg">
          {{ t('equipment.productivity.appliesTo') }}
          <strong>{{ vesselTypeOf(editing) }}</strong>
        </p>
        <AtlField
          v-else
          id="profile-vessel-type"
          :label="t('equipment.productivity.form.vesselType')"
          :hint="t('equipment.productivity.form.vesselTypeHint')"
          :error="errors.vessel_type_id"
        >
          <AtlSelect
            id="profile-vessel-type"
            v-model="newType"
            :options="typeOptions"
            :invalid="!!errors.vessel_type_id"
          />
        </AtlField>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AtlInput
            id="profile-rate"
            v-model="form.productivity_rate"
            inputmode="decimal"
            dir="ltr"
            :label="t('equipment.productivity.form.rate')"
            :error="errors.productivity_rate"
          />
          <AtlInput
            id="profile-overhead"
            v-model="form.fixed_overhead_minutes"
            inputmode="numeric"
            dir="ltr"
            :label="t('equipment.productivity.form.overhead')"
            :hint="t('equipment.productivity.form.overheadHint')"
            :error="errors.fixed_overhead_minutes"
          />
          <AtlInput
            id="profile-from"
            v-model="form.valid_from"
            type="date"
            :label="t('equipment.productivity.form.from')"
            :error="errors.valid_from"
          />
          <AtlInput
            id="profile-to"
            v-model="form.valid_to"
            type="date"
            :min="form.valid_from || undefined"
            :label="t('equipment.productivity.form.to')"
            :hint="t('equipment.productivity.form.toHint')"
            :error="errors.valid_to"
          />
        </div>
      </form>
      <template #footer>
        <AtlButton variant="secondary" :label="t('pilots.form.cancel')" @click="open = false" />
        <AtlButton type="submit" form="profile-form" :loading="saving">
          <AppIcon :name="editing ? 'save' : 'plus'" />
          {{ t(editing ? 'equipment.productivity.save' : 'equipment.productivity.add') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('equipment.productivity.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
