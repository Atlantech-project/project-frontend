<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Select from 'primevue/select'
import AtlIcon from '@/components/AtlIcon.vue'
import { inputClasses } from './inputClasses'

const props = defineProps({
  /** id of the field: the combobox gets it, and AtlField's label (id-label) names it */
  id: { type: String, required: true },
  /** [{ value, label, disabled? }] */
  options: { type: Array, default: () => [] },
  /** Shown while nothing is chosen (value ''); not an option itself */
  placeholder: { type: String, default: '' },
  invalid: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  /** aria-describedby for the combobox (hint or error id) */
  describedBy: { type: String, default: undefined },
  /** A search box in the list; on by default for long lists */
  searchable: { type: Boolean, default: undefined },
  /** Lay the chosen value out by its own text direction, so a Latin label (a terminal code and
   *  name) is cut at its end in Arabic too, not at its start */
  autoDir: { type: Boolean, default: false },
})

const model = defineModel({ type: [String, Number, null], default: '' })

const { t } = useI18n()

// PrimeVue treats '' as "nothing chosen", but our lists use '' for a real choice ("All
// terminals"). Inside, '' travels as a marker and comes back out as ''.
const EMPTY = '__atl-empty__'
const inner = computed({
  get: () => (model.value === '' ? EMPTY : model.value),
  set: (value) => (model.value = value === EMPTY || value == null ? '' : value),
})
const items = computed(() =>
  props.options.map((option) => (option.value === '' ? { ...option, value: EMPTY } : option)),
)
const hasEmptyOption = computed(() => props.options.some((option) => option.value === ''))

// Long lists get a search box (more than 8 choices).
const SEARCH_FROM = 9
const filter = computed(() => props.searchable ?? props.options.length >= SEARCH_FROM)
const empty = computed(() => (model.value === '' && !hasEmptyOption.value) || model.value == null)

const pt = computed(() => ({
  root: {
    class: [
      ...inputClasses({ invalid: props.invalid }),
      'relative flex cursor-pointer items-center !px-0 select-none',
      'focus-within:shadow-focus',
      props.invalid ? '' : 'focus-within:border-edge-focus',
      { '!cursor-not-allowed !bg-subtle !text-fg-disabled': props.disabled },
    ],
  },
  label: {
    class: [
      'min-w-0 flex-1 truncate ps-4 pe-2 !outline-none',
      { 'text-fg-muted': empty.value && !props.disabled },
    ],
    'aria-labelledby': `${props.id}-label`,
    'aria-describedby': props.describedBy,
    dir: props.autoDir ? 'auto' : undefined,
  },
  dropdown: { class: 'flex shrink-0 items-center pe-3 text-fg-muted' },
  overlay: {
    class:
      'mt-1.5 overflow-hidden rounded-card border border-edge bg-card p-2 text-fg shadow-dropdown',
  },
  header: { class: 'p-1 pb-2' },
  pcFilter: {
    root: { class: [...inputClasses(), '!h-9 type-body-s'] },
  },
  // The search box's placeholder says what it does; PrimeVue's loose search icon is left out.
  pcFilterIconContainer: { root: { class: 'hidden' } },
  listContainer: { class: 'max-h-72 overflow-auto' },
  list: { class: 'flex flex-col gap-1.5' },
  option: ({ context }) => ({
    class: [
      'flex min-h-10 cursor-pointer items-center gap-2 rounded-control px-3 py-2 type-body-m',
      context.selected ? 'bg-brand-tint font-semibold' : context.focused ? 'bg-subtle' : '',
      { '!cursor-not-allowed text-fg-disabled': context.disabled },
      'hover:bg-subtle',
    ],
  }),
  optionLabel: { class: 'flex-1' },
  optionCheckIcon: { class: 'order-last size-4 shrink-0 text-brand-secondary' },
  optionBlankIcon: { class: 'order-last size-4 shrink-0' },
  emptyMessage: { class: 'px-3 py-2 type-body-s text-fg-muted' },
  transition: {
    enterFromClass: 'opacity-0 -translate-y-1',
    enterActiveClass: 'transition duration-100 ease-out motion-reduce:transition-none',
    leaveActiveClass: 'transition duration-75 ease-in motion-reduce:transition-none',
    leaveToClass: 'opacity-0',
  },
}))
</script>

<!-- Drop-down list (FE-016 look): PrimeVue Select, unstyled, on the brand tokens. The closed
     field matches the text inputs; the open list is a card with a check on the chosen item,
     keyboard support (arrows, Enter, Esc, type-ahead) and a search box for long lists. -->
<template>
  <Select
    v-model="inner"
    :label-id="id"
    :options="items"
    option-label="label"
    option-value="value"
    option-disabled="disabled"
    :placeholder="placeholder || ' '"
    :disabled="disabled"
    :invalid="invalid"
    :filter="filter"
    :filter-placeholder="t('select.search')"
    :empty-filter-message="t('select.noResults')"
    :empty-message="t('select.empty')"
    auto-filter-focus
    reset-filter-on-hide
    checkmark
    :highlight-on-select="false"
    scroll-height="18rem"
    :pt="pt"
  >
    <template #dropdownicon>
      <AtlIcon name="chevron" :size="16" />
    </template>
  </Select>
</template>
