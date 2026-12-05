// Test helpers for AtlSelect: its list opens in an overlay, so specs pick a value through the
// component (as a click on an option would) and read its value and options from its props.
import { nextTick } from 'vue'
import AtlSelect from '@/components/ui/AtlSelect.vue'

export function findSelect(wrapper, id) {
  const key = id.replace(/^#/, '')
  return wrapper.findAllComponents(AtlSelect).find((select) => select.props('id') === key)
}

export async function choose(wrapper, id, value) {
  const select = findSelect(wrapper, id)
  if (!select) throw new Error(`No AtlSelect ${id}`)
  select.vm.$emit('update:modelValue', value)
  await nextTick()
}

export const selectValue = (wrapper, id) => findSelect(wrapper, id)?.props('modelValue')
export const selectOptions = (wrapper, id) => findSelect(wrapper, id)?.props('options') ?? []
export const selectDisabled = (wrapper, id) => !!findSelect(wrapper, id)?.props('disabled')
export const hasOption = (wrapper, id, value) =>
  selectOptions(wrapper, id).some((option) => option.value === value)
