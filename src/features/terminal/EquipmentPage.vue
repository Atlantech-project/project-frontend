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
import { errorMessage, toApiError } from '@/api/errors'
import { ROLES } from '@/app/roles'
import { useToast } from '@/composables/useToast'
import { useSessionStore } from '@/stores/session'
import {
  UNIT_KEYS,
  availableOf,
  createBody,
  equipment,
  equipmentErrors,
  equipmentForm,
  equipmentPath,
  updateBody,
} from './equipment'

const i18n = useI18n()
const { t, te } = i18n
const session = useSessionStore()
const toast = useToast()
const queryClient = useQueryClient()

// The CT Administrator works on their own terminal.
const terminalId = computed(() => session.user?.terminal_ids?.[0] ?? null)
const canManage = computed(() => session.role === ROLES.TERMINAL_ADMIN)
const key = computed(() => [equipmentPath(terminalId.value), 'list'])

const { data, isPending, isError, error, isFetching, refetch } = useQuery({
  queryKey: key,
  queryFn: () => equipment.list(terminalId.value),
  enabled: computed(() => terminalId.value != null),
})
const rows = computed(() => data.value ?? [])
const { data: categories } = useQuery({
  queryKey: ['/equipment-categories', 'options'],
  queryFn: equipment.categories,
})
const { data: types } = useQuery({
  queryKey: ['/capability-types', 'options'],
  queryFn: equipment.capabilityTypes,
})

const number = (value) => String(Number(value))
const unitOf = (unit) => (UNIT_KEYS[unit] ? t(`equipment.units.${UNIT_KEYS[unit]}`) : '')
const capabilityValue = (c) => `${number(c.value)} ${unitOf(c.unit)}`.trim()
const typeById = computed(() => Object.fromEntries((types.value ?? []).map((ty) => [ty.id, ty])))

const pageError = ref('')
const readOnly = ref(false)

// ---- Add / edit ----
const open = ref(false)
const editing = ref(null)
const form = reactive(equipmentForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const errorCount = computed(() => Object.keys(errors.value).length)
const available = computed(() => availableOf(form))

// A category is used once per terminal: offer only the ones not listed yet.
const freeCategories = computed(() => {
  const used = new Set(rows.value.map((r) => r.equipment_category.id))
  return (categories.value ?? []).filter((c) => !used.has(c.id))
})
const typeOptions = computed(() =>
  (types.value ?? []).map((ty) => ({
    value: ty.id,
    label: unitOf(ty.unit) ? `${ty.name} (${unitOf(ty.unit)})` : ty.name,
  })),
)

function start(row) {
  pageError.value = ''
  editing.value = row
  Object.assign(form, equipmentForm(row))
  errors.value = {}
  formError.value = ''
  open.value = true
}
function addCapability() {
  form.capabilities.push({ capability_type_id: '', value: '' })
}
function removeCapability(index) {
  form.capabilities.splice(index, 1)
  errors.value = {}
}

// A 422 names a field (or capabilities.N.field); its message key is shown when we have the text.
function serverErrors(problem) {
  const found = {}
  for (const [path, list] of Object.entries(problem.fieldErrors ?? {})) {
    const message = list?.[0]
    found[path] = message && te(message) ? t(message) : t('validation.invalid')
  }
  return found
}

async function save() {
  formError.value = ''
  const found = equipmentErrors(form, { isNew: !editing.value })
  errors.value = Object.fromEntries(Object.entries(found).map(([k, msg]) => [k, t(msg)]))
  if (errorCount.value) return
  saving.value = true
  try {
    const record = editing.value
      ? await equipment.update(
          terminalId.value,
          editing.value.id,
          updateBody(form, editing.value.version),
        )
      : await equipment.create(terminalId.value, createBody(form))
    open.value = false
    toast.success(t('equipment.saved', { name: record.equipment_category.name }))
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
      errors.value = serverErrors(problem)
      const onForm = Object.keys(errors.value).filter((k) => k !== 'terminal')
      if (!onForm.length) {
        formError.value = errors.value.terminal ?? errorMessage(problem, i18n)
        errors.value = {}
      }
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
  'equipment',
  'role',
  'quantity',
  'maintenance',
  'blocked',
  'available',
  'capabilities',
  ...(canManage.value ? ['actions'] : []),
])
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-48 Equipment & Cranes (FE-071), Figma "P-48 / CT Equipment & Cranes / *": the terminal's
     equipment by category with its quantities and capabilities; Add and Edit for the CT
     Administrator. The API has no equipment status, cargo compatibility or delete: the row shows
     how many units are in maintenance or blocked, and what is available, instead. -->
<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('equipment.intro') }}</p>
      <AtlButton
        v-if="canManage && terminalId != null"
        :disabled="readOnly || !freeCategories.length"
        @click="start(null)"
      >
        <AppIcon name="plus" />
        {{ t('equipment.add') }}
      </AtlButton>
    </div>

    <AtlAlert v-if="terminalId == null" tone="warning" :title="t('equipment.noTerminal.title')">
      {{ t('equipment.noTerminal.body') }}
    </AtlAlert>
    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="pageError" tone="danger" live="assertive">{{ pageError }}</AtlAlert>

    <section
      v-if="terminalId != null"
      class="overflow-hidden rounded-control border border-edge bg-card"
    >
      <header class="flex h-11 items-center justify-between gap-3 px-4">
        <h2 class="type-strong-m text-fg">{{ t('equipment.table.title') }}</h2>
        <p v-if="rows.length" class="type-caption text-fg-muted" aria-live="polite">
          {{ t('equipment.table.count', rows.length) }}
        </p>
      </header>
      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState :rows="5" /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('equipment.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!rows.length" class="border-t border-edge">
        <AtlEmptyState :title="t('equipment.empty.title')" :message="t('equipment.empty.body')">
          <AtlButton v-if="canManage" :disabled="readOnly" @click="start(null)">
            <AppIcon name="plus" />
            {{ t('equipment.add') }}
          </AtlButton>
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
                class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
              >
                {{ t(`equipment.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.id"
              class="h-14 border-b border-edge last:border-0"
              :data-equipment="row.equipment_category.code"
            >
              <td class="px-4 py-2">
                <p class="type-strong-s text-fg">{{ row.equipment_category.name }}</p>
                <p class="type-mono text-xs text-fg-muted">{{ row.equipment_category.code }}</p>
              </td>
              <td class="px-4 type-body-s text-fg">
                {{ t(`equipment.roles.${row.equipment_category.equipment_role}`) }}
              </td>
              <td class="px-4 type-body-s text-fg">{{ row.quantity }}</td>
              <td
                class="px-4 type-body-s"
                :class="row.maintenance_quantity ? 'text-status-warning-fg' : 'text-fg-muted'"
              >
                {{ row.maintenance_quantity }}
              </td>
              <td
                class="px-4 type-body-s"
                :class="row.blocked_quantity ? 'text-status-danger-fg' : 'text-fg-muted'"
              >
                {{ row.blocked_quantity }}
              </td>
              <td class="px-4 type-strong-s text-fg">{{ row.available_quantity }}</td>
              <td class="px-4 py-2 type-body-s text-fg">
                <template v-if="row.capabilities.length">
                  <p
                    v-for="c in row.capabilities"
                    :key="c.capability_type_id"
                    class="whitespace-nowrap"
                  >
                    <bdi>{{ c.name }}</bdi
                    >: {{ capabilityValue(c) }}
                  </p>
                </template>
                <span v-else class="text-fg-muted">—</span>
              </td>
              <td v-if="canManage" class="px-4">
                <button
                  type="button"
                  :class="rowButton"
                  :disabled="readOnly"
                  :aria-label="t('equipment.table.editRow', { name: row.equipment_category.name })"
                  @click="start(row)"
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
          ? t('equipment.form.editTitle', { name: editing.equipment_category.name })
          : t('equipment.form.newTitle')
      "
    >
      <form id="equipment-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <AtlAlert
          v-if="errorCount"
          tone="info"
          live="assertive"
          :title="t('form.invalid.title', errorCount)"
        >
          {{ t('form.invalid.body') }}
        </AtlAlert>
        <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>

        <AtlField
          v-if="!editing"
          id="equipment-category"
          :label="t('equipment.form.category')"
          :error="errors.equipment_category_id"
        >
          <AtlSelect
            id="equipment-category"
            v-model="form.equipment_category_id"
            :options="
              freeCategories.map((c) => ({
                value: c.id,
                label: `${c.name} · ${t(`equipment.roles.${c.equipment_role}`)}`,
              }))
            "
            :placeholder="t('equipment.form.chooseCategory')"
            :invalid="!!errors.equipment_category_id"
          />
        </AtlField>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <AtlInput
            id="equipment-quantity"
            v-model="form.quantity"
            inputmode="numeric"
            dir="ltr"
            :label="t('equipment.form.quantity')"
            :error="errors.quantity"
          />
          <AtlInput
            id="equipment-maintenance"
            v-model="form.maintenance_quantity"
            inputmode="numeric"
            dir="ltr"
            :label="t('equipment.form.maintenance')"
            :error="errors.maintenance_quantity"
          />
          <AtlInput
            id="equipment-blocked"
            v-model="form.blocked_quantity"
            inputmode="numeric"
            dir="ltr"
            :label="t('equipment.form.blocked')"
            :error="errors.blocked_quantity"
          />
        </div>
        <p class="type-body-s text-fg" aria-live="polite">
          {{ t('equipment.form.available') }}
          <strong :class="available != null && available < 0 ? 'text-status-danger-fg' : ''">{{
            available ?? '—'
          }}</strong>
        </p>

        <fieldset class="flex flex-col gap-3 rounded-control border border-edge p-3">
          <legend class="px-1 type-strong-s text-fg">{{ t('equipment.form.capabilities') }}</legend>
          <p v-if="!form.capabilities.length" class="type-body-s text-fg-muted">
            {{ t('equipment.form.noCapabilities') }}
          </p>
          <div
            v-for="(capability, i) in form.capabilities"
            :key="i"
            class="grid grid-cols-[1fr_140px_auto] items-start gap-3"
          >
            <AtlField
              :id="`capability-type-${i}`"
              :label="t('equipment.form.capability')"
              :error="errors[`capabilities.${i}.capability_type_id`]"
            >
              <AtlSelect
                :id="`capability-type-${i}`"
                v-model="capability.capability_type_id"
                :options="typeOptions"
                :placeholder="t('equipment.form.chooseCapability')"
                :invalid="!!errors[`capabilities.${i}.capability_type_id`]"
              />
            </AtlField>
            <AtlInput
              :id="`capability-value-${i}`"
              v-model="capability.value"
              inputmode="decimal"
              dir="ltr"
              :label="
                unitOf(typeById[capability.capability_type_id]?.unit)
                  ? t('equipment.form.valueIn', {
                      unit: unitOf(typeById[capability.capability_type_id]?.unit),
                    })
                  : t('equipment.form.value')
              "
              :error="errors[`capabilities.${i}.value`]"
            />
            <button
              type="button"
              :class="[rowButton, 'mt-7']"
              :aria-label="t('equipment.form.removeCapability', { n: i + 1 })"
              @click="removeCapability(i)"
            >
              <AppIcon name="trash" />
            </button>
          </div>
          <div>
            <AtlButton variant="secondary" size="sm" @click="addCapability">
              <AppIcon name="plus" />
              {{ t('equipment.form.addCapability') }}
            </AtlButton>
          </div>
        </fieldset>
      </form>
      <template #footer>
        <AtlButton variant="secondary" :label="t('pilots.form.cancel')" @click="open = false" />
        <AtlButton type="submit" form="equipment-form" :loading="saving">
          <AppIcon :name="editing ? 'save' : 'plus'" />
          {{ editing ? t('equipment.form.save') : t('equipment.add') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('equipment.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
