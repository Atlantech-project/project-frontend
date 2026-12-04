<script setup>
import { useI18n } from 'vue-i18n'
import AppIcon from '@/components/AppIcon.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import { inputClasses } from '@/components/ui/inputClasses'
import { moveRow } from './portProfile'

const props = defineProps({
  /** id prefix and error prefix, e.g. "waypoints" -> errors["waypoints.0.latitude"] */
  name: { type: String, required: true },
  title: { type: String, required: true },
  addLabel: { type: String, required: true },
  emptyText: { type: String, required: true },
  /** waypoints have a label column; boundary points don't */
  withLabel: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  /** translated field errors, keyed by API field path */
  errors: { type: Object, default: () => ({}) },
  /** an error about the whole list, e.g. "at least 3 points" */
  listError: { type: String, default: '' },
})

const rows = defineModel({ type: Array, required: true })
const { t } = useI18n()

const fields = () =>
  props.withLabel ? ['label', 'latitude', 'longitude'] : ['latitude', 'longitude']
const errorOf = (index, field) => props.errors[`${props.name}.${index}.${field}`] ?? ''
const cellId = (index, field) => `${props.name}-${index}-${field}`

function add() {
  rows.value = [
    ...rows.value,
    props.withLabel ? { label: '', latitude: '', longitude: '' } : { latitude: '', longitude: '' },
  ]
}
function move(index, step) {
  rows.value = moveRow(rows.value, index, step)
}
function remove(index) {
  rows.value = rows.value.filter((_, i) => i !== index)
}
const cellClass = (index, field) => [
  ...inputClasses({ invalid: !!errorOf(index, field) }),
  '!h-control-sm !px-3',
]
</script>

<!-- An ordered list of points for P-26 (FE-047): the port boundary and a channel's waypoints.
     Order is the position in the list (the API's sequence_order); add, move and remove. -->
<template>
  <section class="overflow-hidden rounded-control border border-edge bg-card">
    <header class="flex min-h-14 items-center justify-between gap-3 border-b border-edge px-4 py-2">
      <h3 class="type-strong-m text-fg">{{ title }}</h3>
      <AtlButton variant="secondary" :disabled="disabled" @click="add">
        <AppIcon name="plus" />
        {{ addLabel }}
      </AtlButton>
    </header>

    <p
      v-if="listError"
      :id="`${name}-error`"
      class="px-4 pt-3 type-body-s text-danger-600"
      role="alert"
    >
      {{ listError }}
    </p>

    <p v-if="!rows.length" class="px-4 py-6 type-body-m text-fg-muted">{{ emptyText }}</p>

    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[760px] text-start">
        <thead class="border-b border-edge bg-subtle">
          <tr class="h-11">
            <th scope="col" class="w-20 px-4 text-start type-strong-s text-fg">
              {{ t('portProfile.points.order') }}
            </th>
            <th
              v-for="field in fields()"
              :key="field"
              scope="col"
              class="px-4 text-start type-strong-s text-fg"
            >
              {{ t(`portProfile.points.${field}`) }}
            </th>
            <th scope="col" class="px-4 text-start type-strong-s text-fg">
              {{ t('portProfile.points.actions') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, index) in rows"
            :key="index"
            class="border-b border-edge align-top last:border-0"
          >
            <td class="px-4 py-3.5 type-strong-m text-fg">{{ index + 1 }}</td>
            <td v-for="field in fields()" :key="field" class="px-4 py-2">
              <label :for="cellId(index, field)" class="sr-only">
                {{ t(`portProfile.points.${field}`) }} {{ index + 1 }}
              </label>
              <input
                :id="cellId(index, field)"
                v-model="row[field]"
                :class="cellClass(index, field)"
                :disabled="disabled"
                :inputmode="field === 'label' ? 'text' : 'decimal'"
                :dir="field === 'label' ? undefined : 'ltr'"
                :maxlength="field === 'label' ? 60 : 14"
                :aria-invalid="!!errorOf(index, field) || undefined"
                :aria-describedby="
                  errorOf(index, field) ? `${cellId(index, field)}-error` : undefined
                "
                autocomplete="off"
              />
              <p
                v-if="errorOf(index, field)"
                :id="`${cellId(index, field)}-error`"
                class="mt-1 type-body-s text-danger-600"
              >
                {{ errorOf(index, field) }}
              </p>
            </td>
            <td class="w-px px-4 py-2 whitespace-nowrap">
              <div class="flex gap-2">
                <AtlButton
                  size="sm"
                  variant="secondary"
                  :disabled="disabled || index === 0"
                  :aria-label="t('portProfile.points.moveUpRow', { n: index + 1 })"
                  @click="move(index, -1)"
                >
                  <AppIcon name="arrowup" />
                  {{ t('portProfile.points.moveUp') }}
                </AtlButton>
                <AtlButton
                  size="sm"
                  variant="secondary"
                  :disabled="disabled || index === rows.length - 1"
                  :aria-label="t('portProfile.points.moveDownRow', { n: index + 1 })"
                  @click="move(index, 1)"
                >
                  <AppIcon name="arrowdown" />
                  {{ t('portProfile.points.moveDown') }}
                </AtlButton>
                <AtlButton
                  size="sm"
                  variant="secondary"
                  :disabled="disabled"
                  :aria-label="t('portProfile.points.removeRow', { n: index + 1 })"
                  @click="remove(index)"
                >
                  <AppIcon name="trash" />
                  {{ t('portProfile.points.remove') }}
                </AtlButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
