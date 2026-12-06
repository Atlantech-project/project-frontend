<script setup>
import { useI18n } from 'vue-i18n'
import AtlTideLogo from '@/components/AtlTideLogo.vue'

defineProps({
  message: { type: String, default: '' },
  /** Grey placeholder rows in the shape of a table, instead of the logo, for lists */
  rows: { type: Number, default: 0 },
})

const { t } = useI18n()
// Varied bar lengths so the placeholder reads as a table, not as stripes.
const WIDTHS = ['w-24', 'w-40', 'w-20', 'w-28', 'w-16']
</script>

<template>
  <div v-if="rows" role="status" aria-live="polite" class="flex flex-col">
    <span class="sr-only">{{ message || t('states.loading') }}</span>
    <div
      v-for="row in rows"
      :key="row"
      class="flex h-14 items-center gap-6 border-b border-edge px-4 last:border-0"
      aria-hidden="true"
    >
      <span
        v-for="(width, column) in WIDTHS"
        :key="column"
        class="h-3 animate-pulse rounded-control bg-subtle motion-reduce:animate-none"
        :class="width"
      />
      <span
        class="ms-auto h-7 w-24 animate-pulse rounded-control bg-subtle motion-reduce:animate-none"
      />
    </div>
  </div>
  <div
    v-else
    role="status"
    aria-live="polite"
    class="grid justify-items-center gap-4 px-4 py-12 text-center"
  >
    <AtlTideLogo :size="96" />
    <p class="text-fg-secondary">{{ message || t('states.loading') }}</p>
  </div>
</template>
