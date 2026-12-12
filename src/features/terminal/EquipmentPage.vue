<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import EquipmentPanel from './EquipmentPanel.vue'
import ProductivityPanel from './ProductivityPanel.vue'

const { t } = useI18n()
const route = useRoute()

const TABS = ['equipment', 'productivity']
const tab = computed(() => (TABS.includes(route.query.tab) ? route.query.tab : 'equipment'))
const tabClass = (active) => [
  'inline-flex h-9 items-center border-b-2 px-1 type-body-m transition-colors',
  'focus-visible:shadow-focus focus-visible:outline-none',
  active ? 'border-brand type-strong-m text-fg' : 'border-transparent text-fg-muted hover:text-fg',
]
</script>

<!-- P-48 Equipment & Cranes (FE-071, FE-073): the terminal's equipment and its productivity
     profiles, one tab each. -->
<template>
  <div class="flex flex-col gap-4">
    <nav class="flex gap-6 border-b border-edge" :aria-label="t('equipment.tabsLabel')">
      <RouterLink
        v-for="name in TABS"
        :key="name"
        :to="{ name: 'terminal-equipment', query: name === 'equipment' ? {} : { tab: name } }"
        :class="tabClass(tab === name)"
        :aria-current="tab === name ? 'page' : undefined"
      >
        {{ t(`equipment.tabs.${name}`) }}
      </RouterLink>
    </nav>
    <EquipmentPanel v-if="tab === 'equipment'" />
    <ProductivityPanel v-else />
  </div>
</template>
