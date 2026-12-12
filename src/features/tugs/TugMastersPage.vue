<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import { ROLES } from '@/app/roles'
import { useSessionStore } from '@/stores/session'
import PilotSchedulePanel from '@/features/pilots/PilotSchedulePanel.vue'
import TugMastersPanel from './TugMastersPanel.vue'
import { tugMasters, tugSchedules } from './tugMasters'

const { t } = useI18n()
const route = useRoute()
const session = useSessionStore()
// The Tug Manager changes the tug masters; the Tug Officer sees them read-only.
const canManage = computed(() => session.role === ROLES.TUG_MANAGER)

const TABS = ['masters', 'shifts']
const tab = computed(() => (TABS.includes(route.query.tab) ? route.query.tab : 'masters'))
const tabClass = (active) => [
  'inline-flex h-9 items-center border-b-2 px-1 type-body-m transition-colors',
  'focus-visible:shadow-focus focus-visible:outline-none',
  active ? 'border-brand type-strong-m text-fg' : 'border-transparent text-fg-muted hover:text-fg',
]
const personLabel = (master) =>
  master.tugboat ? `${master.name} · ${master.tugboat.name}` : master.name
</script>

<!-- P-46 Tug Master Management (FE-069), Figma "P-46 / Tug Master Management / *": the tug
     master accounts with their one tug, and their shifts. The shifts tab reuses the pilots'
     schedule panel on /tug-master-schedules. -->
<template>
  <div class="flex flex-col gap-4">
    <nav class="flex gap-6 border-b border-edge" :aria-label="t('tugMasters.tabsLabel')">
      <RouterLink
        v-for="name in TABS"
        :key="name"
        :to="{ name: 'tug-masters', query: name === 'masters' ? {} : { tab: name } }"
        :class="tabClass(tab === name)"
        :aria-current="tab === name ? 'page' : undefined"
      >
        {{ t(`tugMasters.tabs.${name}`) }}
      </RouterLink>
    </nav>
    <AtlAlert v-if="!canManage" tone="info" :title="t('tugMasters.readOnlyTitle')">
      {{ t('tugMasters.readOnlyBody') }}
    </AtlAlert>
    <TugMastersPanel v-if="tab === 'masters'" :can-manage="canManage" />
    <PilotSchedulePanel
      v-else
      :can-manage="canManage"
      :api="tugSchedules"
      :people="tugMasters"
      text="tugMasters.schedule"
      :person-label="personLabel"
    />
  </div>
</template>
