<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage, toApiError } from '@/api/errors'
import { TIDE_SETS_PATH, tideSets } from './safety'
import { useSafetyLabels } from './useSafetyLabels'

defineProps({
  canManage: { type: Boolean, default: false },
  readOnly: { type: Boolean, default: false },
})
const emit = defineEmits(['read-only'])
const visible = defineModel('visible', { type: Boolean, default: false })

const i18n = useI18n()
const { t, te } = i18n
const labels = useSafetyLabels()
const queryClient = useQueryClient()

const { data, isPending, isError, error, refetch } = useQuery({
  queryKey: [TIDE_SETS_PATH, 'list'],
  queryFn: () => tideSets.list(),
  enabled: visible,
})

// One set at a time is asked about before it is activated.
const asking = ref(null)
const busy = ref(false)
const refusal = ref('')
const notice = ref('')
watch(visible, (open) => {
  if (open) {
    asking.value = null
    refusal.value = ''
    notice.value = ''
  }
})

async function activate(set) {
  busy.value = true
  refusal.value = ''
  try {
    const record = await tideSets.activate(set.id)
    asking.value = null
    notice.value = t('safety.tide.activated', { name: record.version_label })
    queryClient.invalidateQueries({ queryKey: [TIDE_SETS_PATH] })
  } catch (err) {
    const problem = toApiError(err)
    if (problem.code === 'LICENSE_READ_ONLY') {
      visible.value = false
      emit('read-only')
      return
    }
    const key = Object.values(problem.fieldErrors)[0]?.[0]
    refusal.value = key && te(key) ? t(key) : errorMessage(problem, i18n)
  } finally {
    busy.value = false
  }
}

const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-59 tide constituent sets (FE-076), Figma "P-59 / Safety Constraints / Tide constituent
     set activation" and "Datum mismatch refused": the sets loaded by the seeder, newest first.
     The Marine Safety Officer makes one the active set; the server refuses a set whose datum
     differs from the active channel and berths, or one with no constituents. -->
<template>
  <AtlDialog v-model:visible="visible" :title="t('safety.tide.title')">
    <p class="text-fg-muted">{{ t('safety.tide.intro') }}</p>
    <AtlAlert v-if="refusal" tone="danger" live="assertive" :title="t('safety.tide.refused')">
      {{ refusal }}
    </AtlAlert>
    <AtlAlert v-else-if="notice" tone="success">{{ notice }}</AtlAlert>

    <AtlLoadingState v-if="isPending" />
    <AtlErrorState
      v-else-if="isError"
      :title="t('safety.tide.error')"
      :message="errorMessage(error, i18n)"
      retryable
      @retry="refetch()"
    />
    <p v-else-if="!data?.length" class="text-fg-muted">{{ t('safety.tide.empty') }}</p>
    <ul v-else class="flex flex-col divide-y divide-edge rounded-control border border-edge">
      <li v-for="set in data" :key="set.id" class="flex flex-col gap-2 px-3 py-2.5">
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="font-mono type-strong-s text-fg">{{ set.version_label }}</p>
            <p class="type-caption text-fg-muted">
              {{
                t('safety.tide.details', {
                  datum: set.datum_reference,
                  from: labels.date(set.valid_from),
                  count: set.constituents_count ?? 0,
                })
              }}
            </p>
          </div>
          <AtlStatusBadge v-if="set.is_active" value="ACTIVE" />
          <button
            v-else-if="canManage"
            type="button"
            :class="rowButton"
            :disabled="readOnly || busy"
            @click="((asking = set), (refusal = ''), (notice = ''))"
          >
            <AppIcon name="check" />
            {{ t('safety.tide.activate') }}
          </button>
        </div>
        <div
          v-if="asking?.id === set.id"
          class="flex flex-col gap-2 rounded-control border border-status-info-border bg-status-info-bg p-3"
        >
          <p class="type-strong-s text-fg">{{ t('safety.tide.confirmTitle') }}</p>
          <p class="type-body-s text-fg">{{ t('safety.tide.confirmBody') }}</p>
          <div class="flex justify-end gap-2">
            <AtlButton
              variant="secondary"
              size="sm"
              :label="t('safety.tide.cancel')"
              @click="asking = null"
            />
            <AtlButton size="sm" :loading="busy" @click="activate(set)">
              {{ t('safety.tide.confirm') }}
            </AtlButton>
          </div>
        </div>
      </li>
    </ul>
    <template #footer>
      <AtlButton variant="secondary" :label="t('safety.tide.close')" @click="visible = false" />
    </template>
  </AtlDialog>
</template>
