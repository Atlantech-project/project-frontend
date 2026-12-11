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
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlSelect from '@/components/ui/AtlSelect.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { describedBy } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { ROLES } from '@/app/roles'
import { useToast } from '@/composables/useToast'
import { resourceKeys, useResourceList } from '@/composables/useResource'
import { useSessionStore } from '@/stores/session'
import {
  SETTABLE_STATUSES,
  STATUS_FILTERS,
  createBody,
  tugErrors,
  tugForm,
  tugParams,
  tugboats,
  updateBody,
} from './tugboats'

const i18n = useI18n()
const { t } = i18n
const session = useSessionStore()
// The Tug Manager changes the fleet; the Tug Officer sees it read-only.
const canManage = computed(() => session.role === ROLES.TUG_MANAGER)
const queryClient = useQueryClient()
const keys = resourceKeys(tugboats.path)

const filters = reactive({ status: '' })
const filtered = computed(() => !!filters.status)
const params = computed(() => tugParams(filters))
const { items, meta, isPending, isError, error, isFetching, refetch } = useResourceList(
  tugboats,
  params,
)
const total = computed(() => meta.value?.total ?? items.value.length)

const toast = useToast()
const pageError = ref('')
const readOnly = ref(false)

// ---- Add / edit dialog ----
const open = ref(false)
const editing = ref(null)
const form = reactive(tugForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const errorCount = computed(() => Object.keys(errors.value).length)

function start(tug) {
  editing.value = tug
  Object.assign(form, tugForm(tug))
  errors.value = {}
  formError.value = ''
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
  const found = tugErrors(form)
  errors.value = Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
  if (errorCount.value) return
  saving.value = true
  try {
    const record = editing.value
      ? await tugboats.update(editing.value.id, updateBody(form, editing.value.version))
      : await tugboats.create(createBody(form))
    toast.success(t(editing.value ? 'tugs.saved' : 'tugs.created', { name: record.name }))
    open.value = false
    keep()
  } catch (err) {
    refused(err, true)
  } finally {
    saving.value = false
  }
}

// The status select lists the settable statuses; a BUSY tug shows BUSY until one is picked.
const statusOptions = computed(() => {
  const values = [...SETTABLE_STATUSES]
  if (editing.value && !values.includes(form.status)) values.unshift(form.status)
  return values.map((value) => ({
    value,
    label: t(`status.${value}`),
    disabled: !SETTABLE_STATUSES.includes(value),
  }))
})

// ---- Activate / deactivate (PATCH status). Deactivating asks first. ----
const confirmOpen = ref(false)
const target = ref(null)
const toggling = ref(null)

function toggle(tug) {
  pageError.value = ''
  target.value = tug
  if (tug.status !== 'INACTIVE') confirmOpen.value = true
  else setStatus(tug, 'AVAILABLE')
}

async function setStatus(tug, status) {
  toggling.value = tug.id
  try {
    const record = await tugboats.update(tug.id, { status, version: tug.version })
    confirmOpen.value = false
    toast.success(
      t(status === 'INACTIVE' ? 'tugs.deactivated' : 'tugs.activated', { name: record.name }),
    )
    keep()
  } catch (err) {
    refused(err, false)
  } finally {
    toggling.value = null
  }
}

// 409: someone else changed the tug first. Reload shows the latest list.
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

// The API sends decimals as strings with two places: "55.00" → "55", "12.50" → "12.5".
const number = (value) => String(Number(value))

const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
const columns = computed(() => [
  'name',
  'power',
  'capacity',
  'status',
  'master',
  ...(canManage.value ? ['actions'] : []),
])
</script>

<!-- P-45 Tugboat Fleet (FE-068), Figma "P-45 / Tugboat Fleet / *": the port's tugs with power
     (bollard pull), capacity, status and tug master; Add Tugboat, Edit and Activate/Deactivate for
     the Tug Manager, read-only for the Tug Officer. Linking a tug master is done on P-46, and a
     tug is never deleted (no DELETE in the API): Figma's "Remove" is Deactivate here. -->
<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('tugs.intro') }}</p>
      <AtlButton v-if="canManage" :disabled="readOnly" @click="start(null)">
        <AppIcon name="plus" />
        {{ t('tugs.add') }}
      </AtlButton>
    </div>

    <AtlAlert v-if="!canManage" tone="info" :title="t('tugs.readOnlyTitle')">
      {{ t('tugs.readOnlyBody') }}
    </AtlAlert>
    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="pageError" tone="danger" live="assertive">{{ pageError }}</AtlAlert>

    <form class="flex flex-wrap items-start gap-3" role="search" @submit.prevent>
      <div class="w-[220px]">
        <AtlField id="tugs-status" :label="t('tugs.filters.status')">
          <AtlSelect
            id="tugs-status"
            v-model="filters.status"
            :options="
              STATUS_FILTERS.map((value) => ({
                value,
                label: value ? t(`status.${value}`) : t('tugs.filters.allStatuses'),
              }))
            "
          />
        </AtlField>
      </div>
    </form>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-11 items-center justify-between gap-3 px-4">
        <h2 class="type-strong-m text-fg">{{ t('tugs.table.title') }}</h2>
        <p v-if="total" class="type-caption text-fg-muted" aria-live="polite">
          {{ t('tugs.table.count', total) }}
        </p>
      </header>
      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState :rows="4" /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('tugs.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'tugs.empty.filteredTitle' : 'tugs.empty.title')"
          :message="
            t(
              filtered
                ? 'tugs.empty.filteredBody'
                : canManage
                  ? 'tugs.empty.body'
                  : 'tugs.empty.bodyReadOnly',
            )
          "
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('tugs.empty.clear')"
            @click="filters.status = ''"
          />
        </AtlEmptyState>
      </div>
      <div v-else class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
        <table class="w-full min-w-[860px] text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-11">
              <th
                v-for="column in columns"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s text-fg"
              >
                {{ t(`tugs.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tug in items" :key="tug.id" class="h-14 border-b border-edge last:border-0">
              <td class="px-4 type-strong-s text-fg">{{ tug.name }}</td>
              <td class="px-4 type-body-s text-fg">
                {{ t(`tugs.units.${tug.tug_power_unit}`, { value: number(tug.tug_power) }) }}
              </td>
              <td class="px-4 type-body-s text-fg">
                <span v-if="tug.capacity != null">{{ number(tug.capacity) }}</span>
                <span v-else class="text-fg-muted">—</span>
              </td>
              <td class="px-4"><AtlStatusBadge :value="tug.status" /></td>
              <td class="px-4 type-body-s text-fg">
                <template v-if="tug.tug_master">
                  <p>{{ tug.tug_master.name }}</p>
                  <p v-if="!tug.tug_master.is_active" class="type-caption text-fg-muted">
                    {{ t('tugs.table.masterInactive') }}
                  </p>
                </template>
                <AtlStatusBadge v-else value="UNASSIGNED" />
              </td>
              <td v-if="canManage" class="px-4">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly"
                    :aria-label="t('tugs.table.editRow', { name: tug.name })"
                    @click="start(tug)"
                  >
                    <AppIcon name="pencil" />
                    {{ t('tugs.table.edit') }}
                  </button>
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly || toggling === tug.id"
                    :aria-label="
                      t(
                        tug.status === 'INACTIVE'
                          ? 'tugs.table.activateRow'
                          : 'tugs.table.deactivateRow',
                        { name: tug.name },
                      )
                    "
                    @click="toggle(tug)"
                  >
                    <AppIcon :name="tug.status === 'INACTIVE' ? 'check' : 'ban'" />
                    {{
                      t(tug.status === 'INACTIVE' ? 'tugs.table.activate' : 'tugs.table.deactivate')
                    }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="items.length" class="border-t border-edge px-4 py-2.5 type-caption text-fg-muted">
        {{ t('tugs.table.note') }}
      </p>
    </section>

    <AtlDialog
      v-model:visible="open"
      :title="editing ? t('tugs.form.editTitle', { name: editing.name }) : t('tugs.form.newTitle')"
    >
      <form id="tug-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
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
          id="tug-name"
          v-model="form.name"
          :label="t('tugs.form.name')"
          :error="errors.name"
          maxlength="100"
          autocomplete="off"
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <AtlInput
            id="tug-power"
            v-model="form.tug_power"
            inputmode="decimal"
            :label="t('tugs.form.power')"
            :hint="t('tugs.form.powerHint')"
            :error="errors.tug_power"
            dir="ltr"
            autocomplete="off"
          />
          <AtlInput
            id="tug-capacity"
            v-model="form.capacity"
            inputmode="decimal"
            :label="t('tugs.form.capacity')"
            :hint="t('tugs.form.optional')"
            :error="errors.capacity"
            dir="ltr"
            autocomplete="off"
          />
        </div>
        <AtlField id="tug-status" :label="t('tugs.form.status')" :hint="t('tugs.form.statusHint')">
          <AtlSelect
            id="tug-status"
            v-model="form.status"
            :options="statusOptions"
            :described-by="describedBy('tug-status', { hint: t('tugs.form.statusHint') })"
          />
        </AtlField>
        <AtlAlert tone="info" :title="t('tugs.form.masterTitle')">
          {{
            editing?.tug_master
              ? t('tugs.form.masterLinked', { name: editing.tug_master.name })
              : t('tugs.form.masterNone')
          }}
        </AtlAlert>
        <AtlAlert v-if="editing" tone="warning" :title="t('tugs.form.plansTitle')">
          {{ t('tugs.form.plansBody') }}
        </AtlAlert>
      </form>
      <template #footer>
        <AtlButton variant="secondary" :label="t('tugs.form.cancel')" @click="open = false" />
        <AtlButton type="submit" form="tug-form" :loading="saving">
          <AppIcon :name="editing ? 'save' : 'plus'" />
          {{ editing ? t('tugs.form.save') : t('tugs.form.create') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlDialog
      v-model:visible="confirmOpen"
      :title="t('tugs.confirm.title', { name: target?.name ?? '' })"
    >
      <p class="type-strong-s text-fg">
        {{
          t('tugs.confirm.summary', {
            name: target?.name ?? '',
            master: target?.tug_master?.name ?? t('status.UNASSIGNED'),
          })
        }}
      </p>
      <AtlAlert tone="warning" :title="t('tugs.confirm.impactTitle')">
        {{ t('tugs.confirm.impact') }}
      </AtlAlert>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('tugs.confirm.cancel')"
          @click="confirmOpen = false"
        />
        <AtlButton :loading="toggling != null" @click="setStatus(target, 'INACTIVE')">
          <AppIcon name="ban" />
          {{ t('tugs.confirm.button') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('tugs.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
