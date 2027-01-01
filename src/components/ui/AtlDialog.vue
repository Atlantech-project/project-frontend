<script setup>
import { computed } from 'vue'
import Dialog from 'primevue/dialog'

const props = defineProps({
  title: { type: String, required: true },
  /** Esc and the close button; off for dialogs that need an explicit choice */
  closable: { type: Boolean, default: true },
  /** A wider dialog (800px) for forms with long lists side by side */
  wide: { type: Boolean, default: false },
})

const visible = defineModel('visible', { type: Boolean, default: false })

const pt = computed(() => ({
  mask: { class: 'bg-overlay/33 p-4' },
  root: {
    class: [
      'flex max-h-full w-full flex-col gap-5 rounded-card border border-edge bg-card p-6 text-fg shadow-dialog',
      props.wide ? 'max-w-[800px]' : 'max-w-[560px]',
    ],
  },
  header: { class: 'flex shrink-0 items-start justify-between gap-4' },
  title: { class: 'type-h3 text-fg' },
  // A long body (a list of tugs, pilots ...) scrolls inside, so the title and buttons stay on screen.
  // The 4px inset keeps focus rings from being cut at the scroll edge.
  content: { class: '-m-1 flex min-h-0 flex-col gap-4 overflow-y-auto p-1 type-body-m text-fg' },
  footer: { class: 'flex shrink-0 justify-end gap-3' },
  // Opens with a short fade and lift instead of appearing at once (none when motion is reduced).
  transition: {
    enterFromClass: 'opacity-0 scale-95',
    enterActiveClass: 'transition duration-150 ease-out motion-reduce:transition-none',
    leaveActiveClass: 'transition duration-100 ease-in motion-reduce:transition-none',
    leaveToClass: 'opacity-0 scale-95',
  },
}))
</script>

<!-- Modal dialog (FE-032): PrimeVue Dialog, unstyled, on the brand tokens. Body in the default
     slot, buttons in #footer. -->
<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="title"
    :closable="false"
    :close-on-escape="closable"
    :draggable="false"
    :pt="pt"
  >
    <slot />
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </Dialog>
</template>
