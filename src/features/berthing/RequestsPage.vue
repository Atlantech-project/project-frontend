<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlSelect from '@/components/ui/AtlSelect.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage } from '@/api/errors'
import { liveState, useLiveEvent } from '@/app/liveUpdates'
import { ROLES } from '@/app/roles'
import { useResourceList } from '@/composables/useResource'
import { useTerminalOptions } from '@/features/terminals/useTerminalOptions'
import { useSessionStore } from '@/stores/session'
import {
  EMPTY_FILTERS,
  PAGE_SIZE,
  STATUS_FILTERS,
  badEtaRange,
  berthingRequests,
  isFiltered,
  requestParams,
} from './requests'
import { useRequestLabels } from './useRequestLabels'

const i18n = useI18n()
const { t } = i18n
const router = useRouter()
const session = useSessionStore()
const labels = useRequestLabels()
const { options: terminals } = useTerminalOptions()

// Port Authority Staff create requests (berthing-requests.manage). The form (P-35) and the
// details page (P-36) are linked once their routes exist.
const canCreate = computed(
  () => session.role === ROLES.PORT_STAFF && router.hasRoute('berthing-request-new'),
)
const canOpen = router.hasRoute('berthing-request')

const filters = reactive({ ...EMPTY_FILTERS })
const page = ref(1)

// The search box waits for a pause in typing before asking the server.
const search = ref('')
let searchTimer
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (filters.q = value), 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))
watch(filters, () => (page.value = 1))

const filtered = computed(() => isFiltered(filters))
const badRange = computed(() => badEtaRange(filters))
function clearFilters() {
  search.value = ''
  Object.assign(filters, EMPTY_FILTERS)
}

const params = computed(() => requestParams({ ...filters, page: page.value }))
const { items, meta, isPending, isError, error, isFetching, refetch, dataUpdatedAt } =
  useResourceList(berthingRequests, params)
const total = computed(() => meta.value?.total ?? items.value.length)
const lastPage = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const firstRow = computed(() => (page.value - 1) * PAGE_SIZE + 1)
const lastRow = computed(() => firstRow.value + items.value.length - 1)

// Live updates (CT-05): the list reloads by itself; the changed row is marked for a moment,
// as in Figma's "updated in place" row.
const changed = ref(new Set())
const timers = new Set()
useLiveEvent('REQUEST_STATUS_CHANGED', ({ id }) => {
  if (id == null) return
  changed.value = new Set(changed.value).add(id)
  const timer = setTimeout(() => {
    timers.delete(timer)
    const next = new Set(changed.value)
    next.delete(id)
    changed.value = next
  }, 6000)
  timers.add(timer)
})
onBeforeUnmount(() => timers.forEach(clearTimeout))

// The browser's own short reconnects don't count as paused; a refused stream does.
const live = computed(() => ['open', 'connecting'].includes(liveState.value))
const updatedAt = computed(() =>
  dataUpdatedAt.value ? new Date(dataUpdatedAt.value).toISOString() : null,
)

const statusOptions = computed(() =>
  STATUS_FILTERS.map((value) => ({
    value,
    label: value ? t(`status.${value}`) : t('requests.filters.allStatuses'),
  })),
)
const terminalOptions = computed(() => [
  { value: '', label: t('requests.filters.allTerminals') },
  ...terminals.value.map((terminal) => ({ value: String(terminal.id), label: terminal.name })),
])

const columns = ['request', 'vessel', 'terminal', 'eta', 'status', 'created']

function open(request) {
  router.push({ name: 'berthing-request', params: { id: request.id } })
}
</script>

<!-- P-34 Berthing Requests (FE-054), Figma "P-34 / Berthing Requests / *": the request register,
     newest first, with status, terminal, vessel search and ETA filters, and live status updates
     (CT-05). Figma's "Date" filter is the ETA range, the one date the API filters on. A
     terminal-scoped user sees only their terminal's requests (the server filters). -->
<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('requests.intro') }}</p>
      <div class="flex items-center gap-4">
        <p class="flex flex-col items-end type-caption text-fg-muted" aria-live="polite">
          <span class="inline-flex items-center gap-1.5 type-strong-xs text-fg">
            <span
              class="size-2 rounded-full"
              :class="live ? 'bg-status-success-fg' : 'bg-fg-muted'"
              aria-hidden="true"
            />
            {{ t(live ? 'requests.live.on' : 'requests.live.off') }}
          </span>
          <span v-if="updatedAt">
            {{ t('requests.live.updated', { time: labels.clock(updatedAt) }) }}
          </span>
        </p>
        <AtlButton v-if="canCreate" @click="router.push({ name: 'berthing-request-new' })">
          <AppIcon name="plus" />
          {{ t('requests.new') }}
        </AtlButton>
      </div>
    </div>

    <form
      class="flex flex-wrap items-start gap-3 rounded-control border border-edge bg-subtle p-3"
      role="search"
      @submit.prevent
    >
      <div class="min-w-[180px] flex-[1.4]">
        <AtlInput
          id="requests-search"
          v-model="search"
          type="search"
          :label="t('requests.filters.search')"
          :placeholder="t('requests.filters.searchPlaceholder')"
          autocomplete="off"
        />
      </div>
      <div class="min-w-[150px] flex-1">
        <AtlField id="requests-status" :label="t('requests.filters.status')">
          <AtlSelect id="requests-status" v-model="filters.status" :options="statusOptions" />
        </AtlField>
      </div>
      <div class="min-w-[150px] flex-1">
        <AtlField id="requests-terminal" :label="t('requests.filters.terminal')">
          <AtlSelect
            id="requests-terminal"
            v-model="filters.terminal"
            auto-dir
            :options="terminalOptions"
          />
        </AtlField>
      </div>
      <div class="w-[140px]">
        <AtlInput
          id="requests-eta-from"
          v-model="filters.from"
          type="date"
          :label="t('requests.filters.etaFrom')"
        />
      </div>
      <div class="w-[140px]">
        <AtlInput
          id="requests-eta-to"
          v-model="filters.to"
          type="date"
          :label="t('requests.filters.etaTo')"
          :error="badRange ? t('requests.filters.badRange') : ''"
        />
      </div>
      <div class="self-end pb-0.5">
        <AtlButton
          variant="secondary"
          :label="t('requests.filters.clear')"
          :disabled="!filtered"
          @click="clearFilters"
        />
      </div>
    </form>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-12 items-center justify-between gap-3 px-4">
        <h2 class="type-h3 text-fg">{{ t('requests.table.title') }}</h2>
        <p class="type-caption text-fg-muted">{{ t('requests.table.utc') }}</p>
      </header>

      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState :rows="6" /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('requests.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'requests.empty.filteredTitle' : 'requests.empty.title')"
          :message="t(filtered ? 'requests.empty.filteredBody' : 'requests.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('requests.filters.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <template v-else>
        <div class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
          <table class="w-full min-w-[900px] text-start">
            <thead class="border-y border-edge bg-subtle">
              <tr class="h-11">
                <th
                  v-for="column in columns"
                  :key="column"
                  scope="col"
                  class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
                >
                  {{ t(`requests.table.${column}`) }}
                </th>
                <th v-if="canOpen" scope="col" class="px-4 text-start type-strong-s text-fg">
                  {{ t('requests.table.actions') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="request in items"
                :key="request.id"
                class="h-16 border-b border-edge transition-colors last:border-0"
                :class="{ 'bg-subtle': changed.has(request.id) }"
                :data-request="request.id"
              >
                <td class="px-4 py-2">
                  <p class="type-strong-s text-fg">
                    {{ t('requests.table.number', { id: request.id }) }}
                  </p>
                  <p class="type-caption text-fg-muted">
                    <bdi>{{ request.carrier_voyage_number ?? '—' }}</bdi>
                  </p>
                </td>
                <td class="px-4 py-2">
                  <p class="type-body-s text-fg">
                    <bdi>{{ request.vessel?.name }}</bdi>
                  </p>
                  <p class="type-caption text-fg-muted">
                    {{ t('requests.table.imo', { imo: request.vessel?.imo_number }) }}
                  </p>
                </td>
                <td class="px-4 py-2 type-body-s text-fg">
                  <bdi>{{
                    request.requested_terminal?.name ??
                    t('requests.table.terminalNumber', { id: request.requested_terminal_id })
                  }}</bdi>
                </td>
                <td class="px-4 py-2 whitespace-nowrap">
                  <p class="type-body-s text-fg">{{ labels.day(request.requested_eta) }}</p>
                  <p class="type-caption text-fg-muted">
                    {{ t('requests.table.utcTime', { time: labels.clock(request.requested_eta) }) }}
                  </p>
                </td>
                <td class="px-4 py-2">
                  <AtlStatusBadge :value="request.status" />
                  <p v-if="changed.has(request.id)" class="mt-1 type-caption text-fg-muted">
                    {{ t('requests.table.updatedLive') }}
                  </p>
                </td>
                <td class="px-4 py-2 whitespace-nowrap">
                  <p class="type-body-s text-fg">
                    <bdi v-if="request.submitter">{{ request.submitter.name }}</bdi>
                    <span v-else class="text-fg-muted">—</span>
                  </p>
                  <p class="type-caption text-fg-muted">
                    {{
                      t('requests.table.createdAt', {
                        day: labels.day(request.created_at),
                        time: labels.clock(request.created_at),
                      })
                    }}
                  </p>
                </td>
                <td v-if="canOpen" class="px-4 py-2">
                  <button
                    type="button"
                    class="inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
                    :aria-label="t('requests.table.openRow', { id: request.id })"
                    @click="open(request)"
                  >
                    <AppIcon name="eye" />
                    {{ t('requests.table.open') }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer class="flex items-center justify-between gap-3 border-t border-edge px-4 py-2.5">
          <p class="type-caption text-fg-muted" aria-live="polite">
            {{ t('requests.table.shown', { from: firstRow, to: lastRow, total }) }}
          </p>
          <div v-if="lastPage > 1" class="flex items-center gap-3">
            <p class="type-caption text-fg-muted">
              {{ t('requests.table.page', { page, pages: lastPage }) }}
            </p>
            <AtlButton
              variant="secondary"
              size="sm"
              :label="t('requests.table.previous')"
              :disabled="page <= 1"
              @click="page--"
            />
            <AtlButton
              variant="secondary"
              size="sm"
              :label="t('requests.table.next')"
              :disabled="page >= lastPage"
              @click="page++"
            />
          </div>
        </footer>
      </template>
    </section>

    <AtlAlert tone="info" :title="t('requests.lifecycleTitle')">
      {{ t('requests.lifecycle') }}
    </AtlAlert>
  </div>
</template>
