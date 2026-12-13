<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import { ROLES } from '@/app/roles'
import { useSessionStore } from '@/stores/session'
import YardBlocksView from './YardBlocksView.vue'
import YardSlotsView from './YardSlotsView.vue'
import YardZonesView from './YardZonesView.vue'

const { t } = useI18n()
const route = useRoute()
const session = useSessionStore()

// The CT Administrator works on their own terminal.
const terminalId = computed(() => session.user?.terminal_ids?.[0] ?? null)
const canManage = computed(() => session.role === ROLES.TERMINAL_ADMIN)
const id = (value) => (/^\d+$/.test(String(value ?? '')) ? Number(value) : null)
const blockId = computed(() => id(route.query.block))
const zoneId = computed(() => id(route.query.zone))
const yardId = computed(() => id(route.query.yard))
</script>

<!-- P-49 Container Yard Structure (FE-072), Figma "P-49 / Container Yard Structure / *": the
     terminal's yards and zones, a zone's blocks, and a block's slots, one level per view
     (?zone=, ?block=) so the browser's back button walks back up. -->
<template>
  <div class="flex flex-col gap-4">
    <p class="type-body-l text-fg-muted">{{ t('yard.intro') }}</p>
    <AtlAlert v-if="terminalId == null" tone="warning" :title="t('equipment.noTerminal.title')">
      {{ t('equipment.noTerminal.body') }}
    </AtlAlert>
    <template v-else>
      <YardSlotsView
        v-if="blockId"
        :key="`b${blockId}`"
        :terminal-id="terminalId"
        :block-id="blockId"
        :can-manage="canManage"
      />
      <YardBlocksView
        v-else-if="zoneId"
        :key="`z${zoneId}`"
        :terminal-id="terminalId"
        :zone-id="zoneId"
        :can-manage="canManage"
      />
      <YardZonesView v-else :terminal-id="terminalId" :yard-id="yardId" :can-manage="canManage" />
    </template>
  </div>
</template>
