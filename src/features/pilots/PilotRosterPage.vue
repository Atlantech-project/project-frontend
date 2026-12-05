<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import { ROLES } from '@/app/roles'
import { useSessionStore } from '@/stores/session'
import PilotSchedulePanel from './PilotSchedulePanel.vue'
import PilotsPanel from './PilotsPanel.vue'
import RankLimitsPanel from './RankLimitsPanel.vue'

const { t } = useI18n()
const route = useRoute()
const session = useSessionStore()
// The Pilotage Manager changes the roster; the Pilotage Officer sees it read-only.
const canManage = computed(() => session.role === ROLES.PILOTAGE_MANAGER)

const TABS = ['pilots', 'schedule', 'ranks']
const tab = computed(() => (TABS.includes(route.query.tab) ? route.query.tab : 'pilots'))
const tabClass = (active) => [
  'inline-flex h-9 items-center border-b-2 px-1 type-body-m transition-colors',
  'focus-visible:shadow-focus focus-visible:outline-none',
  active ? 'border-brand type-strong-m text-fg' : 'border-transparent text-fg-muted hover:text-fg',
]
</script>

<!-- P-43 Pilot Roster & Availability (FE-066): the pilots, their shift schedule and the rank
     limits, one tab each. -->
<template>
  <div class="flex flex-col gap-4">
    <nav class="flex gap-6 border-b border-edge" :aria-label="t('pilots.tabsLabel')">
      <RouterLink
        v-for="name in TABS"
        :key="name"
        :to="{ name: 'pilot-roster', query: name === 'pilots' ? {} : { tab: name } }"
        :class="tabClass(tab === name)"
        :aria-current="tab === name ? 'page' : undefined"
      >
        {{ t(`pilots.tabs.${name}`) }}
      </RouterLink>
    </nav>
    <AtlAlert v-if="!canManage" tone="info" :title="t('pilots.readOnlyTitle')">
      {{ t('pilots.readOnlyBody') }}
    </AtlAlert>
    <PilotsPanel v-if="tab === 'pilots'" :can-manage="canManage" />
    <PilotSchedulePanel v-else-if="tab === 'schedule'" :can-manage="canManage" />
    <RankLimitsPanel v-else :can-manage="canManage" />
  </div>
</template>
