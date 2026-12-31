// Test helpers for AtlDateInput: its calendar opens in an overlay, so specs set a value through
// the component (as a click on a day would) and read it from its props.
import { nextTick } from 'vue'
import AtlDateInput from '@/components/ui/AtlDateInput.vue'

export function findDate(wrapper, id) {
  const key = id.replace(/^#/, '')
  return wrapper.findAllComponents(AtlDateInput).find((input) => input.props('id') === key)
}

export async function pickDate(wrapper, id, value) {
  const input = findDate(wrapper, id)
  if (!input) throw new Error(`No AtlDateInput ${id}`)
  input.vm.$emit('update:modelValue', value)
  await nextTick()
}

export const dateValue = (wrapper, id) => findDate(wrapper, id)?.props('modelValue')
