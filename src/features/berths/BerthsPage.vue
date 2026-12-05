<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlIcon from '@/components/AtlIcon.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, toApiError } from '@/api/errors'
import { resourceKeys, useResourceList } from '@/composables/useResource'
import BerthStatusDialog from './BerthStatusDialog.vue'
import { useBerthStatus } from './useBerthStatus'
import {
  STATUS_FILTERS,
  berthParams,
  berths,
  listTerminals,
  location,
  terminalNames,
} from './berths'

const i18n = useI18n()
const { t } = i18n
const route = useRoute()
const queryClient = useQueryClient()
const keys = resourceKeys(berths.path)
// Back from create or edit: ?saved=<code> shows which berth was saved.
const savedCode = computed(() => route.query.saved ?? '')

const filters = reactive({ q: '', terminal: '', status: '' })

// The search box waits for a pause in typing before asking the server.
const search = ref('')
let searchTimer
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (filters.q = value), 300)
})

const filtered = computed(() => !!filters.q.trim() || !!filters.terminal || !!filters.status)
function clearFilters() {
  search.value = ''
  Object.assign(filters, { q: '', terminal: '', status: '' })
}

const { data: terminalOptions } = useQuery({
  queryKey: ['berths', 'terminal-options'],
  queryFn: listTerminals,
})

const params = computed(() => berthParams(filters))
const { items, meta, isPending, isError, error, isFetching, refetch } = useResourceList(
  berths,
  params,
)
const total = computed(() => meta.value?.total ?? items.value.length)

// Row actions: Deactivate for an active berth, Activate otherwise (maintenance is on Edit).
const notice = ref('')
const readOnly = ref(false)
const status = useBerthStatus({
  onSaved(record) {
    queryClient.setQueryData(keys.detail(record.id), record)
    queryClient.invalidateQueries({ queryKey: keys.lists })
    notice.value = t(`berths.statusSaved.${record.status}`, { code: record.code })
  },
  onError(err) {
    const problem = toApiError(err)
    if (problem.code === 'LICENSE_READ_ONLY') {
      readOnly.value = true
      status.dialog.value = false
      return ''
    }
    // Someone else changed the berth: show the latest rows, then let the user try again.
    if (problem.isConflict) queryClient.invalidateQueries({ queryKey: keys.lists })
    return errorMessage(problem, i18n)
  },
})
const rowAction = (berth) => (berth.status === 'ACTIVE' ? 'deactivate' : 'activate')
function act(berth) {
  notice.value = ''
  status.ask(berth, rowAction(berth))
}

const selectClass = [...inputClasses(), 'appearance-none pe-8']
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-28 Berth Management (FE-049), Figma "P-28 / Berth Management": the port's berths with
     search, terminal and status filters, Create Berth, Edit and Activate/Deactivate. Fields
     follow the API (decided 2026-12-04): name and depth datum are shown; the licence bar has
     no API yet. -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('berths.intro') }}</p>
      <RouterLink
        :to="{ name: 'berth-new' }"
        class="inline-flex h-control items-center gap-2 rounded-control bg-brand px-4 type-strong-m text-fg-inverse transition-colors hover:bg-brand-hover focus-visible:shadow-focus focus-visible:outline-none"
      >
        <AppIcon name="plus" />
        {{ t('berths.create') }}
      </RouterLink>
    </div>

    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="status.error.value && !status.dialog.value" tone="danger" live="assertive">
      {{ status.error.value }}
    </AtlAlert>
    <AtlAlert v-else-if="notice" tone="success">{{ notice }}</AtlAlert>
    <AtlAlert v-else-if="savedCode" tone="success">
      {{ t('berths.saved', { code: savedCode }) }}
    </AtlAlert>

    <form class="flex flex-wrap items-start gap-3" role="search" @submit.prevent>
      <div class="w-[300px]">
        <AtlInput
          v-model="search"
          type="search"
          :label="t('berths.filters.search')"
          :placeholder="t('berths.filters.searchPlaceholder')"
        />
      </div>
      <div class="w-[240px]">
        <AtlField id="berths-terminal" :label="t('berths.filters.terminal')">
          <div class="relative">
            <select id="berths-terminal" v-model="filters.terminal" :class="selectClass">
              <option value="">{{ t('berths.filters.allTerminals') }}</option>
              <option v-for="terminal in terminalOptions" :key="terminal.id" :value="terminal.id">
                {{ terminal.code }} · {{ terminal.name }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
      </div>
      <div class="w-[220px]">
        <AtlField id="berths-status" :label="t('berths.filters.status')">
          <div class="relative">
            <select id="berths-status" v-model="filters.status" :class="selectClass">
              <option v-for="value in STATUS_FILTERS" :key="value" :value="value">
                {{ value ? t(`status.${value}`) : t('berths.filters.allStatuses') }}
              </option>
            </select>
            <AtlIcon
              name="chevron"
              :size="16"
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
            />
          </div>
        </AtlField>
      </div>
    </form>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-11 items-center justify-between gap-3 px-4">
        <h2 class="type-strong-m text-fg">{{ t('berths.table.title') }}</h2>
        <p v-if="total" class="type-caption text-fg-muted" aria-live="polite">
          {{ t('berths.table.count', total) }}
        </p>
      </header>

      <div v-if="isPending" class="border-t border-edge">
        <AtlLoadingState />
      </div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('berths.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'berths.empty.filteredTitle' : 'berths.empty.title')"
          :message="t(filtered ? 'berths.empty.filteredBody' : 'berths.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('berths.empty.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <div v-else class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
        <table class="w-full min-w-[1040px] text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-11">
              <th
                v-for="column in [
                  'code',
                  'terminals',
                  'length',
                  'depth',
                  'loa',
                  'status',
                  'location',
                  'actions',
                ]"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s text-fg"
              >
                {{ t(`berths.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="berth in items"
              :key="berth.id"
              class="h-14 border-b border-edge last:border-0"
            >
              <td class="px-4">
                <p class="type-mono text-fg">{{ berth.code }}</p>
                <p v-if="berth.name" class="type-caption text-fg-muted">{{ berth.name }}</p>
              </td>
              <td class="px-4 type-body-s text-fg">{{ terminalNames(berth) }}</td>
              <td class="px-4 type-body-s text-fg" dir="ltr">{{ berth.length }}</td>
              <td class="px-4 type-body-s text-fg">
                <span dir="ltr">{{ berth.water_depth }}</span>
                <span class="text-fg-muted"> · {{ berth.depth_datum }}</span>
              </td>
              <td class="px-4 type-body-s text-fg" dir="ltr">{{ berth.max_vessel_loa }}</td>
              <td class="px-4"><AtlStatusBadge :value="berth.status" /></td>
              <td class="px-4 type-body-s text-fg">
                <span v-if="location(berth)" dir="ltr">{{ location(berth) }}</span>
                <span v-else class="text-fg-muted">—</span>
              </td>
              <td class="px-4">
                <div class="flex items-center gap-2">
                  <RouterLink
                    :to="{ name: 'berth-edit', params: { id: berth.id } }"
                    :class="rowButton"
                    :aria-label="t('berths.table.editRow', { code: berth.code })"
                  >
                    <AppIcon name="pencil" />
                    {{ t('berths.table.edit') }}
                  </RouterLink>
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly || status.working.value === berth.id"
                    :aria-label="
                      t(`berths.table.${rowAction(berth)}Row`, {
                        code: berth.code,
                      })
                    "
                    @click="act(berth)"
                  >
                    <AppIcon :name="rowAction(berth) === 'deactivate' ? 'ban' : 'check'" />
                    {{ t(`berths.actions.${rowAction(berth)}`) }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <BerthStatusDialog
      v-model:visible="status.dialog.value"
      :code="status.target.value?.berth.code"
      :action="status.target.value?.action"
      :loading="status.working.value != null"
      :error="status.error.value"
      @confirm="status.confirm"
    />
  </div>
</template>
