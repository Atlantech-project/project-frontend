<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlSelect from '@/components/ui/AtlSelect.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage } from '@/api/errors'
import { ROLES } from '@/app/roles'
import { useResourceList } from '@/composables/useResource'
import { useRequestLabels } from '@/features/berthing/useRequestLabels'
import { useTerminalOptions } from '@/features/terminals/useTerminalOptions'
import { useSessionStore } from '@/stores/session'
import {
  EMPTY_FILTERS,
  PAGE_SIZE,
  STATUS_FILTERS,
  badRange as isBadRange,
  isFiltered,
  planParams,
  plans,
} from './plans'

const i18n = useI18n()
const { t } = i18n
const router = useRouter()
const session = useSessionStore()
const labels = useRequestLabels()

// Terminal roles only ever get their own terminal's plans (the server filters), so they get no
// terminal filter. Only Port Authority Staff can open a request (P-36).
const TERMINAL_ROLES = [ROLES.TERMINAL_ADMIN, ROLES.TERMINAL_OFFICER]
const terminalScoped = computed(() => TERMINAL_ROLES.includes(session.role))
const canOpenRequest = computed(
  () => session.role === ROLES.PORT_STAFF && router.hasRoute('berthing-request'),
)
const { options: terminals } = useTerminalOptions({
  enabled: computed(() => !terminalScoped.value),
})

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
const badRange = computed(() => isBadRange(filters))
function clearFilters() {
  search.value = ''
  Object.assign(filters, EMPTY_FILTERS)
}

// Refreshed by the live events PLAN_CONFIRMED, PLAN_CANCELLED and REQUEST_STATUS_CHANGED
// (src/api/events.js).
const params = computed(() => planParams({ ...filters, page: page.value }))
const { items, meta, isPending, isError, error, isFetching, refetch } = useResourceList(
  plans,
  params,
)
const total = computed(() => meta.value?.total ?? items.value.length)
const lastPage = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const firstRow = computed(() => (page.value - 1) * PAGE_SIZE + 1)
const lastRow = computed(() => firstRow.value + items.value.length - 1)

const statusOptions = computed(() =>
  STATUS_FILTERS.map((value) => ({
    value,
    label: value ? t(`status.${value}`) : t('plans.filters.allStatuses'),
  })),
)
const terminalOptions = computed(() => [
  { value: '', label: t('plans.filters.allTerminals') },
  ...terminals.value.map((terminal) => ({ value: String(terminal.id), label: terminal.name })),
])

const columns = ['vessel', 'request', 'terminal', 'berth', 'planned', 'status', 'confirmed']

// "13 Dec 2026, 06:00 – 14:00" on one day; both days when the time at the berth runs past midnight.
function plannedRange(plan) {
  if (!plan.planned_start) return null
  const startDay = labels.day(plan.planned_start)
  const start = labels.clock(plan.planned_start)
  if (!plan.planned_end) return { day: startDay, time: start }
  const endDay = labels.day(plan.planned_end)
  const end = labels.clock(plan.planned_end)
  return endDay === startDay
    ? { day: startDay, time: `${start} – ${end}` }
    : { day: `${startDay} – ${endDay}`, time: `${start} – ${end}` }
}

function openRequest(plan) {
  router.push({ name: 'berthing-request', params: { id: plan.berthing_request.id } })
}
</script>

<!-- P-39 Operational Plans (FE-062): every plan of the port, the last confirmed first, with its
     vessel, request, terminal, berth, time at the berth and status. Read-only: plans are made on
     P-38 and finish with the departure on P-36. One plan's page (P-40) is not built yet. -->
<template>
  <div class="flex flex-col gap-4">
    <p class="type-body-l text-fg-muted">{{ t('plans.intro') }}</p>

    <form
      class="flex flex-wrap items-start gap-3 rounded-control border border-edge bg-subtle p-3"
      role="search"
      @submit.prevent
    >
      <div class="min-w-[180px] flex-[1.4]">
        <AtlInput
          id="plans-search"
          v-model="search"
          type="search"
          :label="t('plans.filters.search')"
          :placeholder="t('plans.filters.searchPlaceholder')"
          autocomplete="off"
        />
      </div>
      <div class="min-w-[150px] flex-1">
        <AtlField id="plans-status" :label="t('plans.filters.status')">
          <AtlSelect id="plans-status" v-model="filters.status" :options="statusOptions" />
        </AtlField>
      </div>
      <div v-if="!terminalScoped" class="min-w-[150px] flex-1">
        <AtlField id="plans-terminal" :label="t('plans.filters.terminal')">
          <AtlSelect
            id="plans-terminal"
            v-model="filters.terminal"
            auto-dir
            :options="terminalOptions"
          />
        </AtlField>
      </div>
      <div class="w-[140px]">
        <AtlInput
          id="plans-from"
          v-model="filters.from"
          type="date"
          :label="t('plans.filters.from')"
        />
      </div>
      <div class="w-[140px]">
        <AtlInput
          id="plans-to"
          v-model="filters.to"
          type="date"
          :label="t('plans.filters.to')"
          :error="badRange ? t('plans.filters.badRange') : ''"
        />
      </div>
      <div class="self-end pb-0.5">
        <AtlButton
          variant="secondary"
          :label="t('plans.filters.clear')"
          :disabled="!filtered"
          @click="clearFilters"
        />
      </div>
    </form>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-12 items-center justify-between gap-3 px-4">
        <h2 class="type-h3 text-fg">{{ t('plans.table.title') }}</h2>
        <p class="type-caption text-fg-muted">{{ t('plans.table.utc') }}</p>
      </header>

      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState :rows="6" /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('plans.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'plans.empty.filteredTitle' : 'plans.empty.title')"
          :message="t(filtered ? 'plans.empty.filteredBody' : 'plans.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('plans.filters.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <template v-else>
        <div class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
          <table class="w-full min-w-[960px] text-start">
            <thead class="border-y border-edge bg-subtle">
              <tr class="h-11">
                <th
                  v-for="column in columns"
                  :key="column"
                  scope="col"
                  class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
                >
                  {{ t(`plans.table.${column}`) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="plan in items"
                :key="plan.id"
                class="h-16 border-b border-edge last:border-0"
                :data-plan="plan.id"
              >
                <td class="px-4 py-2">
                  <p class="type-strong-s text-fg">
                    <bdi>{{ plan.vessel.name }}</bdi>
                  </p>
                  <p class="type-caption text-fg-muted">
                    {{ t('plans.table.imo', { imo: plan.vessel.imo_number }) }}
                  </p>
                </td>
                <td class="px-4 py-2">
                  <button
                    v-if="canOpenRequest"
                    type="button"
                    class="type-body-s text-fg-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                    :aria-label="t('plans.table.openRequest', { id: plan.berthing_request.id })"
                    @click="openRequest(plan)"
                  >
                    {{ t('plans.table.requestNumber', { id: plan.berthing_request.id }) }}
                  </button>
                  <p v-else class="type-body-s text-fg">
                    {{ t('plans.table.requestNumber', { id: plan.berthing_request.id }) }}
                  </p>
                  <p class="type-caption text-fg-muted">
                    <bdi>{{ plan.berthing_request.carrier_voyage_number ?? '—' }}</bdi>
                  </p>
                </td>
                <td class="px-4 py-2 type-body-s text-fg">
                  <bdi>{{ plan.terminal.name }}</bdi>
                </td>
                <td class="px-4 py-2 type-body-s text-fg">
                  <template v-if="plan.berth">
                    <span class="type-mono">{{ plan.berth.code }}</span>
                    <span v-if="plan.berth.name" class="block type-caption text-fg-muted">
                      <bdi>{{ plan.berth.name }}</bdi>
                    </span>
                  </template>
                  <span v-else class="text-fg-muted">—</span>
                </td>
                <td class="px-4 py-2 whitespace-nowrap">
                  <template v-if="plannedRange(plan)">
                    <p class="type-body-s text-fg">{{ plannedRange(plan).day }}</p>
                    <p class="type-caption text-fg-muted">
                      <bdi dir="ltr">{{ plannedRange(plan).time }}</bdi>
                    </p>
                  </template>
                  <span v-else class="type-body-s text-fg-muted">—</span>
                </td>
                <td class="px-4 py-2">
                  <AtlStatusBadge :value="plan.status" />
                </td>
                <td class="px-4 py-2 whitespace-nowrap">
                  <p class="type-body-s text-fg">
                    <bdi>{{ plan.confirmed_by.name }}</bdi>
                  </p>
                  <p class="type-caption text-fg-muted">
                    {{
                      t('plans.table.confirmedAt', {
                        day: labels.day(plan.confirmed_at),
                        time: labels.clock(plan.confirmed_at),
                      })
                    }}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer class="flex items-center justify-between gap-3 border-t border-edge px-4 py-2.5">
          <p class="type-caption text-fg-muted" aria-live="polite">
            {{ t('plans.table.shown', { from: firstRow, to: lastRow, total }) }}
          </p>
          <div v-if="lastPage > 1" class="flex items-center gap-3">
            <p class="type-caption text-fg-muted">
              {{ t('plans.table.page', { page, pages: lastPage }) }}
            </p>
            <AtlButton
              variant="secondary"
              size="sm"
              :label="t('plans.table.previous')"
              :disabled="page <= 1"
              @click="page--"
            />
            <AtlButton
              variant="secondary"
              size="sm"
              :label="t('plans.table.next')"
              :disabled="page >= lastPage"
              @click="page++"
            />
          </div>
        </footer>
      </template>
    </section>
  </div>
</template>
