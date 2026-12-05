<script setup>
import { useI18n } from 'vue-i18n'
import AppIcon from '@/components/AppIcon.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'

defineProps({
  /** the berth's code, for the title */
  code: { type: String, default: '' },
  /** 'maintenance' | 'deactivate' */
  action: { type: String, default: 'deactivate' },
  loading: { type: Boolean, default: false },
  /** a refusal from the server, shown above the buttons */
  error: { type: String, default: '' },
})
const emit = defineEmits(['confirm'])
const visible = defineModel('visible', { type: Boolean, default: false })

const { t } = useI18n()
</script>

<!-- P-28 "Confirmed-plan warning": taking a berth out of service asks first. The API gives no
     count of the plans that use the berth, so the impact is said in general terms. -->
<template>
  <AtlDialog v-model:visible="visible" :title="t(`berths.confirm.${action}.title`, { code })">
    <AtlAlert tone="warning" :title="t('berths.confirm.impactTitle')">
      {{ t('berths.confirm.impact', { code }) }}
    </AtlAlert>
    <AtlAlert v-if="error" tone="danger" live="assertive">{{ error }}</AtlAlert>
    <template #footer>
      <AtlButton variant="secondary" :label="t('berths.confirm.cancel')" @click="visible = false" />
      <AtlButton :loading="loading" @click="emit('confirm')">
        <AppIcon :name="action === 'maintenance' ? 'wrench' : 'ban'" />
        {{ t(`berths.confirm.${action}.button`) }}
      </AtlButton>
    </template>
  </AtlDialog>
</template>
