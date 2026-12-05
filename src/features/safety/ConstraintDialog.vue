<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '@/components/AppIcon.vue'
import AtlIcon from '@/components/AtlIcon.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import { describedBy, inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import {
  berthsOf,
  constraintErrors,
  constraintForm,
  constraints,
  createBody,
  updateBody,
} from './safety'
import { useSafetyLabels } from './useSafetyLabels'

const props = defineProps({
  /** the constraint to edit; null adds a new one */
  row: { type: Object, default: null },
  types: { type: Array, default: () => [] },
  terminals: { type: Array, default: () => [] },
  berths: { type: Array, default: () => [] },
  imdgClasses: { type: Array, default: () => [] },
  categories: { type: Array, default: () => [] },
})
const emit = defineEmits(['saved', 'conflict', 'read-only'])
const visible = defineModel('visible', { type: Boolean, default: false })

const i18n = useI18n()
const { t } = i18n
const labels = useSafetyLabels()

const form = reactive(constraintForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const errorCount = computed(() => Object.keys(errors.value).length)

watch(visible, (open) => {
  if (!open) return
  Object.assign(form, constraintForm(props.row))
  errors.value = {}
  formError.value = ''
})

// In force, only the end can change (port-api.yaml); the type never changes after create.
const onlyEnd = computed(() => props.row?.state === 'ACTIVE')
const type = computed(() =>
  props.types.find((x) => String(x.id) === String(form.constraint_type_id)),
)
const unitLabel = computed(() => (type.value ? labels.unit(type.value.unit) : ''))
// New links go to active terminals; the one already set stays offered.
const terminalOptions = computed(() =>
  props.terminals.filter((x) => x.is_active !== false || String(x.id) === form.terminal_id),
)
const berthOptions = computed(() => berthsOf(props.berths, form.terminal_id))
watch(
  () => form.terminal_id,
  () => {
    if (form.berth_id && !berthOptions.value.some((b) => String(b.id) === form.berth_id))
      form.berth_id = ''
  },
)

async function save() {
  formError.value = ''
  const found = constraintErrors(form, { type: type.value, row: props.row })
  errors.value = Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
  if (errorCount.value) return
  saving.value = true
  try {
    const record = props.row
      ? await constraints.update(props.row.id, updateBody(form, props.row))
      : await constraints.create(createBody(form))
    visible.value = false
    emit('saved', record, !props.row)
  } catch (err) {
    const problem = toApiError(err)
    if (problem.isConflict) {
      visible.value = false
      emit('conflict')
    } else if (problem.code === 'LICENSE_READ_ONLY') {
      visible.value = false
      emit('read-only')
    } else if (problem.isValidation) {
      errors.value = fieldMessages(problem, i18n)
      if (!errorCount.value) formError.value = errorMessage(problem, i18n)
    } else formError.value = errorMessage(problem, i18n)
  } finally {
    saving.value = false
  }
}

const select = (field) => [
  ...inputClasses({ invalid: !!errors.value[field] }),
  'appearance-none pe-8',
]
</script>

<!-- P-59 add / edit constraint (FE-076), Figma "P-59 / Safety Constraints / Create constraint":
     type, value in the type's unit, where it applies (port-wide, a terminal, one of its berths,
     an IMDG class, an equipment category) and the period. An upcoming constraint changes in
     full; one in force changes only its end. The Figma notes field has no API, so it is left
     out; so is the vessel type, which has no list to pick from yet. -->
<template>
  <AtlDialog
    v-model:visible="visible"
    :title="row ? t('safety.form.editTitle') : t('safety.form.newTitle')"
  >
    <form id="constraint-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
      <AtlAlert
        v-if="errorCount"
        tone="info"
        live="assertive"
        :title="t('form.invalid.title', errorCount)"
      >
        {{ t('form.invalid.body') }}
      </AtlAlert>
      <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
      <AtlAlert v-if="onlyEnd" tone="info" :title="t('safety.form.inForceTitle')">
        {{ t('safety.form.inForceBody') }}
      </AtlAlert>

      <AtlField
        id="constraint-type"
        :label="t('safety.form.type')"
        :hint="row ? t('safety.form.typeFixed') : ''"
        :error="errors.constraint_type_id"
      >
        <div class="relative">
          <select
            id="constraint-type"
            v-model="form.constraint_type_id"
            :class="select('constraint_type_id')"
            :disabled="!!row"
            :aria-describedby="
              describedBy('constraint-type', {
                error: errors.constraint_type_id,
                hint: row ? t('safety.form.typeFixed') : '',
              })
            "
          >
            <option value="" disabled>{{ t('safety.form.typePlaceholder') }}</option>
            <option v-for="item in types" :key="item.id" :value="String(item.id)">
              {{ labels.typeName(item) }}
            </option>
          </select>
          <AtlIcon
            name="chevron"
            :size="16"
            class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
          />
        </div>
      </AtlField>
      <p v-if="type" class="-mt-2 type-caption text-fg-muted">
        {{ t(`safety.categories.${type.category}`) }} ·
        {{ t(`safety.comparatorHints.${type.comparator}`, { unit: unitLabel }) }}
      </p>

      <AtlInput
        id="constraint-value"
        v-model="form.value"
        inputmode="decimal"
        :label="unitLabel ? t('safety.form.valueIn', { unit: unitLabel }) : t('safety.form.value')"
        :hint="t('safety.form.valueHint')"
        :error="errors.value"
        :disabled="onlyEnd"
        dir="ltr"
        autocomplete="off"
      />

      <div class="grid grid-cols-2 gap-3">
        <AtlField
          id="constraint-terminal"
          :label="t('safety.form.terminal')"
          :error="errors.terminal_id"
        >
          <div class="relative">
            <select
              id="constraint-terminal"
              v-model="form.terminal_id"
              :class="select('terminal_id')"
              :disabled="onlyEnd"
            >
              <option value="">{{ t('safety.scope.portWide') }}</option>
              <option v-for="item in terminalOptions" :key="item.id" :value="String(item.id)">
                {{ item.name }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
        <AtlField id="constraint-berth" :label="t('safety.form.berth')" :error="errors.berth_id">
          <div class="relative">
            <select
              id="constraint-berth"
              v-model="form.berth_id"
              :class="select('berth_id')"
              :disabled="onlyEnd || !form.terminal_id"
            >
              <option value="">{{ t('safety.form.allBerths') }}</option>
              <option v-for="item in berthOptions" :key="item.id" :value="String(item.id)">
                {{ item.code }}{{ item.name ? ` · ${item.name}` : '' }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
        <AtlField id="constraint-imdg" :label="t('safety.form.imdg')" :error="errors.imdg_class">
          <div class="relative">
            <select
              id="constraint-imdg"
              v-model="form.imdg_class"
              :class="select('imdg_class')"
              :disabled="onlyEnd"
            >
              <option value="">{{ t('safety.form.anyCargo') }}</option>
              <option v-for="item in imdgClasses" :key="item.code" :value="item.code">
                {{ item.code }} · {{ item.name }}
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
          id="constraint-equipment"
          :label="t('safety.form.equipment')"
          :error="errors.equipment_category_id"
        >
          <div class="relative">
            <select
              id="constraint-equipment"
              v-model="form.equipment_category_id"
              :class="select('equipment_category_id')"
              :disabled="onlyEnd"
            >
              <option value="">{{ t('safety.form.anyEquipment') }}</option>
              <option v-for="item in categories" :key="item.id" :value="String(item.id)">
                {{ item.name }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
        <AtlInput
          id="constraint-from"
          v-model="form.active_from"
          type="datetime-local"
          :label="t('safety.form.from')"
          :error="errors.active_from"
          :disabled="onlyEnd"
        />
        <AtlInput
          id="constraint-to"
          v-model="form.active_to"
          type="datetime-local"
          :label="t('safety.form.to')"
          :hint="t('safety.form.toHint')"
          :error="errors.active_to"
        />
      </div>
      <p class="type-caption text-fg-muted">{{ t('safety.form.timeZone') }}</p>

      <AtlAlert
        v-if="type?.is_hard_safety_limit"
        tone="danger"
        :title="t('safety.form.strictTitle')"
      >
        {{ t('safety.form.strictBody') }}
      </AtlAlert>
    </form>
    <template #footer>
      <AtlButton variant="secondary" :label="t('safety.form.cancel')" @click="visible = false" />
      <AtlButton type="submit" form="constraint-form" :loading="saving">
        <AppIcon :name="row ? 'save' : 'plus'" />
        {{ row ? t('safety.form.save') : t('safety.form.create') }}
      </AtlButton>
    </template>
  </AtlDialog>
</template>
