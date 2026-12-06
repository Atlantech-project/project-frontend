<script setup>
import { useI18n } from 'vue-i18n'
import AppIcon from '@/components/AppIcon.vue'
import { toastItems, useToast } from '@/composables/useToast'

const { t } = useI18n()
const { dismiss } = useToast()
const items = toastItems()

const tones = {
  success: {
    box: 'border-status-success-border',
    icon: 'check',
    iconClass: 'bg-status-success-bg text-status-success-fg',
  },
  danger: {
    box: 'border-status-danger-border',
    icon: 'alert',
    iconClass: 'bg-status-danger-bg text-status-danger-fg',
  },
}
</script>

<!-- Toasts: short "done" messages in the top corner (top-right in English, top-left in
     Arabic) that fade out after a few seconds. Errors stay inline on the page. -->
<template>
  <div
    class="pointer-events-none fixed end-4 top-4 z-[1200] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    role="status"
    aria-live="polite"
    aria-atomic="false"
  >
    <TransitionGroup
      enter-from-class="opacity-0 -translate-y-2"
      enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-200 ease-in motion-reduce:transition-none"
    >
      <div
        v-for="item in items"
        :key="item.id"
        class="pointer-events-auto flex items-start gap-3 rounded-card border bg-card p-3 text-fg shadow-dropdown"
        :class="tones[item.tone]?.box"
        data-test="toast"
      >
        <span
          class="grid size-6 shrink-0 place-items-center rounded-full"
          :class="tones[item.tone]?.iconClass"
          aria-hidden="true"
        >
          <AppIcon :name="tones[item.tone]?.icon ?? 'check'" :size="14" />
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
          <p v-if="item.title" class="type-strong-m text-fg">{{ item.title }}</p>
          <p class="type-body-s text-fg-secondary">{{ item.message }}</p>
        </div>
        <button
          type="button"
          class="grid size-6 shrink-0 place-items-center rounded-control text-fg-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:shadow-focus focus-visible:outline-none"
          :aria-label="t('toast.close')"
          @click="dismiss(item.id)"
        >
          <AppIcon name="x" :size="14" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
