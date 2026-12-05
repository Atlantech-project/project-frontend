<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PortSettingsPanel from './PortSettingsPanel.vue'
import PortShiftsPanel from './PortShiftsPanel.vue'

const { t } = useI18n()
const route = useRoute()
// ?tab=shifts opens the Port shifts tab; the settings are the default.
const tab = computed(() => (route.query.tab === 'shifts' ? 'shifts' : 'settings'))

const tabs = ['settings', 'shifts']
const tabClass = (active) => [
  'inline-flex h-9 items-center border-b-2 px-1 type-body-m transition-colors',
  'focus-visible:shadow-focus focus-visible:outline-none',
  active ? 'border-brand type-strong-m text-fg' : 'border-transparent text-fg-muted hover:text-fg',
]
</script>

<!-- P-62 Operational Settings (FE-051), Figma "P-62 / Operational Settings": two tabs, the
     port settings and the port shifts. Port Admin only. -->
<template>
  <div class="flex flex-col gap-4">
    <nav class="flex gap-6 border-b border-edge" :aria-label="t('settings.tabsLabel')">
      <RouterLink
        v-for="name in tabs"
        :key="name"
        :to="{ name: 'settings', query: name === 'shifts' ? { tab: 'shifts' } : {} }"
        :class="tabClass(tab === name)"
        :aria-current="tab === name ? 'page' : undefined"
      >
        {{ t(`settings.tabs.${name}`) }}
      </RouterLink>
    </nav>
    <template v-if="tab === 'settings'">
      <p class="type-body-l text-fg-muted">{{ t('settings.intro') }}</p>
      <PortSettingsPanel />
    </template>
    <PortShiftsPanel v-else />
  </div>
</template>
