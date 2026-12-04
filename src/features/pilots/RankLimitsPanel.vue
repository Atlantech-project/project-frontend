<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import { describedBy, inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, toApiError } from '@/api/errors'
import {
  RANKS,
  RANK_LIMITS_PATH,
  limitError,
  limitValue,
  limitsInOrder,
  pilots,
  rankLimits,
} from './pilots'

defineProps({
  canManage: { type: Boolean, default: false },
})

const i18n = useI18n()
const { t, te } = i18n
const queryClient = useQueryClient()
const queryKey = [RANK_LIMITS_PATH]

const {
  data: limits,
  isPending,
  isError,
  error: loadError,
  refetch,
} = useQuery({ queryKey, queryFn: rankLimits.list })
const { data: roster } = useQuery({
  queryKey: ['/pilots', 'list', 'options'],
  queryFn: () => pilots.list({ per_page: 100 }),
})
// Active pilots at each rank.
const counts = computed(() => {
  const byRank = Object.fromEntries(RANKS.map((r) => [r, 0]))
  for (const p of roster.value?.items ?? []) if (p.is_active) byRank[p.pilot_rank] += 1
  return byRank
})
const rows = computed(() =>
  [...(limits.value ?? [])].sort(
    (a, b) => RANKS.indexOf(a.pilot_rank) - RANKS.indexOf(b.pilot_rank),
  ),
)

const text = (limit) => (limit.max_vessel_loa == null ? '' : String(limit.max_vessel_loa))
const form = ref({})
function fill(list) {
  form.value = Object.fromEntries((list ?? []).map((l) => [l.pilot_rank, text(l)]))
}
watch(limits, (list, before) => list && !before && fill(list), { immediate: true })

const errors = ref({})
const notice = ref('')
const formError = ref('')
const readOnly = ref(false)
const saving = ref(null)
const changed = (limit) => String(form.value[limit.pilot_rank] ?? '').trim() !== text(limit)

async function save(limit) {
  const rank = limit.pilot_rank
  notice.value = ''
  formError.value = ''
  const key = limitError(form.value[rank])
  errors.value = key ? { [rank]: t(key) } : {}
  if (key) return
  // The ranks must stay in order once this one changes (the server checks again).
  const next = Object.fromEntries(rows.value.map((l) => [l.pilot_rank, l.max_vessel_loa]))
  next[rank] = limitValue(form.value[rank])
  if (!limitsInOrder(next)) {
    errors.value = { [rank]: t('errors.pilot_rank_limits.order') }
    return
  }
  saving.value = rank
  try {
    const record = await rankLimits.update(rank, next[rank], limit.version)
    queryClient.setQueryData(queryKey, (list) =>
      (list ?? []).map((l) => (l.pilot_rank === rank ? record : l)),
    )
    form.value = { ...form.value, [rank]: text(record) }
    notice.value = t('pilots.ranks.saved', { rank: t(`pilots.ranks.${rank}`) })
  } catch (err) {
    const problem = toApiError(err)
    if (problem.isConflict) conflict.value = true
    else if (problem.code === 'LICENSE_READ_ONLY') readOnly.value = true
    else if (problem.isValidation) {
      const field = problem.fieldErrors.max_vessel_loa?.[0]
      if (field && te(field)) errors.value = { [rank]: t(field) }
      else formError.value = errorMessage(problem, i18n)
    } else formError.value = errorMessage(problem, i18n)
  } finally {
    saving.value = null
  }
}

const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    fill(await queryClient.fetchQuery({ queryKey, queryFn: rankLimits.list, staleTime: 0 }))
    errors.value = {}
    conflict.value = false
  } finally {
    reloading.value = false
  }
}
</script>

<!-- P-43 Rank limits tab (FE-066), Figma "P-43 / Pilot Roster / Rank limits": the largest
     vessel LOA each rank may pilot. The API has three ranks (FIRST most senior); an empty value
     means no limit. -->
<template>
  <div class="flex flex-col gap-3">
    <p class="type-body-l text-fg-muted">{{ t('pilots.ranks.intro') }}</p>
    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
    <AtlAlert v-else-if="notice" tone="success">{{ notice }}</AtlAlert>

    <AtlLoadingState v-if="isPending" />
    <AtlErrorState
      v-else-if="isError"
      :title="t('pilots.ranks.loadError')"
      :message="errorMessage(loadError, i18n)"
      retryable
      @retry="refetch()"
    />
    <section v-else class="overflow-hidden rounded-control border border-edge bg-card">
      <table class="w-full text-start">
        <thead class="border-b border-edge bg-subtle">
          <tr class="h-11">
            <th
              v-for="column in ['rank', 'loa', 'pilots', ...(canManage ? ['actions'] : [])]"
              :key="column"
              scope="col"
              class="px-4 text-start type-strong-s text-fg"
            >
              {{ t(`pilots.ranks.table.${column}`) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="limit in rows"
            :key="limit.pilot_rank"
            class="border-b border-edge last:border-0"
          >
            <th scope="row" class="px-4 py-3 text-start type-strong-s text-fg">
              {{ t(`pilots.ranks.${limit.pilot_rank}`) }}
            </th>
            <td class="px-4 py-3">
              <template v-if="canManage">
                <input
                  :id="`rank-${limit.pilot_rank}`"
                  v-model="form[limit.pilot_rank]"
                  inputmode="decimal"
                  dir="ltr"
                  autocomplete="off"
                  :placeholder="t('pilots.ranks.noLimit')"
                  :class="[
                    ...inputClasses({ invalid: !!errors[limit.pilot_rank] }),
                    'max-w-[200px]',
                  ]"
                  :disabled="readOnly"
                  :aria-label="
                    t('pilots.ranks.loaFor', { rank: t(`pilots.ranks.${limit.pilot_rank}`) })
                  "
                  :aria-invalid="!!errors[limit.pilot_rank] || undefined"
                  :aria-describedby="
                    describedBy(`rank-${limit.pilot_rank}`, { error: errors[limit.pilot_rank] })
                  "
                />
                <p
                  v-if="errors[limit.pilot_rank]"
                  :id="`rank-${limit.pilot_rank}-error`"
                  class="mt-1 type-caption text-status-danger-fg"
                >
                  {{ errors[limit.pilot_rank] }}
                </p>
              </template>
              <span v-else class="type-body-s text-fg" dir="ltr">
                {{ limit.max_vessel_loa ?? t('pilots.ranks.noLimit') }}
              </span>
            </td>
            <td class="px-4 py-3 type-body-s text-fg">{{ counts[limit.pilot_rank] }}</td>
            <td v-if="canManage" class="px-4 py-3">
              <AtlButton
                size="sm"
                variant="secondary"
                :loading="saving === limit.pilot_rank"
                :disabled="readOnly || !changed(limit)"
                @click="save(limit)"
              >
                <AppIcon name="save" />
                {{ t('pilots.ranks.save') }}
              </AtlButton>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
    <p class="type-caption text-fg-muted">{{ t('pilots.ranks.note') }}</p>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('pilots.ranks.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
