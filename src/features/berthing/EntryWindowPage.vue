<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { useLiveEvent } from '@/app/liveUpdates'
import { useToast } from '@/composables/useToast'
import { resourceKeys } from '@/composables/useResource'
import { useSessionStore } from '@/stores/session'
import { berthingRequests } from './requests'
import {
  REASON_MAX,
  ageHours,
  confirmWindow,
  entryWindowActions,
  fetchPart1Result,
  percent,
  recomputeWindows,
  rejectWindows,
  reopenWindow,
  resultState,
  timeline,
} from './entryWindow'
import { useRequestLabels } from './useRequestLabels'

const i18n = useI18n()
const { t, te } = i18n
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const labels = useRequestLabels()
const toast = useToast()
const queryClient = useQueryClient()
const keys = resourceKeys(berthingRequests.path)

const id = computed(() => route.params.id)

const requestQuery = useQuery({
  queryKey: computed(() => keys.detail(id.value)),
  queryFn: () => berthingRequests.get(id.value),
})
const request = requestQuery.data

// Under /berthing-requests, so the live events that touch requests refresh it too (FE-033).
const resultKey = computed(() => [`/berthing-requests/${id.value}/part1-result`])
const resultQuery = useQuery({
  queryKey: resultKey,
  queryFn: () => fetchPart1Result(id.value),
  retry: (count, err) => toApiError(err).status !== 404 && count < 2,
})
const result = resultQuery.data
const resultMissing = computed(
  () => resultQuery.isError.value && toApiError(resultQuery.error.value).status === 404,
)

const requestMissing = computed(
  () => requestQuery.isError.value && toApiError(requestQuery.error.value).status === 404,
)
const isPending = computed(
  () => requestQuery.isPending.value || (resultQuery.isPending.value && !resultMissing.value),
)
const loadError = computed(() => {
  if (requestQuery.isError.value && !requestMissing.value) return requestQuery.error.value
  if (resultQuery.isError.value && !resultMissing.value) return resultQuery.error.value
  return null
})

// A 202 (recompute, reopen) starts a new run: wait for its event.
const waiting = ref(false)
const state = computed(() =>
  waiting.value ? 'calculating' : resultState(result.value, { missing: resultMissing.value }),
)
const proposal = computed(() => result.value?.proposal ?? null)
const actions = computed(() =>
  waiting.value ? [] : entryWindowActions(request.value, result.value, session.role),
)
const can = (action) => actions.value.includes(action)

const windows = computed(() => result.value?.windows ?? [])
const strip = computed(() => timeline(result.value))
const confirmedId = computed(() => proposal.value?.confirmed_window_id ?? null)
const confirmedWindow = computed(() => windows.value.find((w) => w.id === confirmedId.value))

// The window chosen in the table; the first one by default.
const selectedId = ref(null)
watch(
  windows,
  (list) => {
    if (!list.some((w) => w.id === selectedId.value)) selectedId.value = list[0]?.id ?? null
  },
  { immediate: true },
)
const selected = computed(() => windows.value.find((w) => w.id === selectedId.value))

const sources = computed(() => result.value?.data_sources ?? [])
const anyStale = computed(() => sources.value.some((s) => s.data_stale))

// ---- Formatting ----
const when = (iso) => `${labels.day(iso)} · ${labels.clock(iso)}`
// Keeps a time range in reading order in Arabic ("13:00–16:00", not "16:00–13:00").
const ltr = (text) => `\u2066${text}\u2069`
const range = (start, end) =>
  labels.day(start) === labels.day(end)
    ? `${labels.day(start)} · ${ltr(`${labels.clock(start)}–${labels.clock(end)}`)}`
    : ltr(`${when(start)} – ${when(end)}`)
const constraintName = (code) =>
  code ? (te(`safety.types.${code}`) ? t(`safety.types.${code}`) : code) : '—'
const confidence = (value) =>
  percent(value) == null ? '—' : t('entryWindow.windows.percent', { value: percent(value) })
const metres = (value) =>
  value == null ? '—' : t('requestDetails.units.metres', { value: String(Number(value)) })
const age = (iso) => {
  const hours = ageHours(iso)
  if (hours == null) return ''
  if (hours >= 48) {
    const days = Math.floor(hours / 24)
    return t('entryWindow.sources.ageDays', { count: days }, days)
  }
  return t('entryWindow.sources.age', { count: hours }, hours)
}

const facts = computed(() => {
  const r = request.value ?? {}
  const v = r.vessel ?? {}
  return [
    [t('requestDetails.fields.loa'), metres(v.loa)],
    [t('requestDetails.fields.arrivalDraft'), metres(r.arrival_draft)],
    [t('requestDetails.fields.vesselType'), v.vessel_type?.name ?? '—'],
    [t('requestDetails.fields.imo'), v.imo_number ?? '—'],
    [t('requestDetails.fields.terminal'), r.requested_terminal?.name ?? '—'],
  ]
})

// ---- Decisions ----
const busy = ref(null)
const actionError = ref('')
const errorKey = ref('')
const conflict = ref(false)
const reloading = ref(false)
const dialog = ref(null) // confirm · reject · reopen
const reason = ref('')
const reasonError = ref('')

function open(kind) {
  actionError.value = ''
  errorKey.value = ''
  reason.value = ''
  reasonError.value = ''
  dialog.value = kind
}

function readReason() {
  const text = reason.value.trim()
  if (!text) reasonError.value = t('entryWindow.reason.required')
  else if (text.length > REASON_MAX) reasonError.value = t('entryWindow.reason.tooLong')
  else return text
  return null
}

async function act(kind, work) {
  busy.value = kind
  actionError.value = ''
  errorKey.value = ''
  try {
    await work()
    dialog.value = null
    toast.success(t(`entryWindow.done.${kind}`, { id: request.value.id }))
  } catch (err) {
    refused(err)
  } finally {
    busy.value = null
  }
}

function saveRequest(record) {
  const { part1_run: run, ...saved } = record
  queryClient.setQueryData(keys.detail(id.value), saved)
  queryClient.invalidateQueries({ queryKey: keys.lists })
  return run
}

function confirmSelected() {
  act('confirm', async () => {
    saveRequest(await confirmWindow(proposal.value, selectedId.value))
    await resultQuery.refetch()
  })
}

function rejectAll() {
  const text = readReason()
  if (text == null) return
  act('reject', async () => {
    queryClient.setQueryData(resultKey.value, await rejectWindows(proposal.value, text))
  })
}

function recompute() {
  dialog.value = null
  act('recompute', async () => {
    saveRequest(await recomputeWindows(request.value))
    waiting.value = true
  })
}

function reopen() {
  const text = readReason()
  if (text == null) return
  act('reopen', async () => {
    saveRequest(await reopenWindow(request.value, text))
    waiting.value = true
  })
}

function refused(err) {
  const problem = toApiError(err)
  if (problem.code === 'VERSION_CONFLICT') {
    dialog.value = null
    conflict.value = true
    return
  }
  const fields = problem.isValidation ? fieldMessages(problem, i18n) : {}
  if (dialog.value && fields.reason) {
    reasonError.value = fields.reason
    return
  }
  dialog.value = null
  errorKey.value = problem.messageKey ?? ''
  actionError.value = Object.values(fields)[0] ?? errorMessage(problem, i18n)
}

// These refusals are fixed by a new calculation: offer Recompute beside the message.
const offerRecompute = computed(
  () =>
    can('recompute') &&
    ['errors.entry_windows.forecast_outdated', 'errors.entry_windows.window_passed'].includes(
      errorKey.value,
    ),
)
const offerReload = computed(() =>
  ['errors.entry_windows.not_latest_result', 'errors.entry_windows.not_open'].includes(
    errorKey.value,
  ),
)

async function reload() {
  reloading.value = true
  try {
    await Promise.all([requestQuery.refetch(), resultQuery.refetch()])
    conflict.value = false
    actionError.value = ''
    errorKey.value = ''
  } finally {
    reloading.value = false
  }
}

// ---- Live result (CT-05): ENTRY_WINDOW_READY, or RUN_FAILED for PART1 ----
const isThis = (data) => String(data?.id) === String(id.value)
useLiveEvent('ENTRY_WINDOW_READY', (data) => {
  if (!isThis(data)) return
  waiting.value = false
  resultQuery.refetch()
})
useLiveEvent('RUN_FAILED', (data) => {
  if (!isThis(data) || data.run_type !== 'PART1') return
  waiting.value = false
  resultQuery.refetch()
})
watch(id, () => {
  waiting.value = false
  actionError.value = ''
  errorKey.value = ''
})

const stateAlert = computed(
  () =>
    ({
      calculating: { tone: 'info', key: 'calculating' },
      failed: { tone: 'danger', key: 'failed' },
      'no-data': { tone: 'warning', key: 'noData' },
      'no-window': { tone: 'warning', key: 'noWindow' },
    })[state.value] ?? null,
)
</script>

<!-- P-37 Entry-Time Window Review (FE-057), Figma "P-37 / Entry-Time Window Review / *": the
     latest AI Part 1 result of a berthing request. Port Authority Staff confirm one safe window,
     reject them all with a reason, recompute, or reopen a confirmed window. The run answers on
     the live stream (CT-05). API first: the page shows what part1-result returns (windows,
     blocked periods with their limiting constraint, data sources and their age); the Figma
     weather readings and manual data entry (FE-058, Sprint 7) are not in the API. -->
<template>
  <div class="flex flex-col gap-4">
    <RouterLink
      :to="{ name: 'berthing-request', params: { id } }"
      class="inline-flex w-fit items-center gap-1.5 type-label-m text-fg-link hover:underline"
    >
      <AppIcon name="arrowleft" class="rtl:rotate-180" />
      {{ t('entryWindow.back') }}
    </RouterLink>

    <AtlLoadingState v-if="isPending" :rows="6" />
    <AtlEmptyState
      v-else-if="requestMissing"
      :title="t('requestDetails.missing.title')"
      :message="t('requestDetails.missing.body')"
    >
      <AtlButton
        variant="secondary"
        :label="t('requestDetails.back')"
        @click="router.push({ name: 'berthing-requests' })"
      />
    </AtlEmptyState>
    <AtlErrorState
      v-else-if="loadError"
      :title="t('entryWindow.error')"
      :message="errorMessage(loadError, i18n)"
      retryable
      @retry="reload()"
    />

    <template v-else-if="request">
      <!-- Request header -->
      <section class="rounded-control border border-edge bg-card p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex flex-wrap items-baseline gap-3">
            <h2 class="type-h2 text-fg">
              <bdi>{{ request.vessel?.name }}</bdi>
            </h2>
            <p class="type-strong-s text-fg-muted">
              {{ t('requests.table.number', { id: request.id }) }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <AtlStatusBadge :value="request.status" />
            <AtlButton
              v-if="can('reopen')"
              variant="secondary"
              :disabled="busy != null"
              @click="open('reopen')"
            >
              <AppIcon name="refresh" />
              {{ t('entryWindow.actions.reopen') }}
            </AtlButton>
          </div>
        </div>
        <p class="mt-3 type-body-s text-fg">
          <template v-for="([label, value], index) in facts" :key="label">
            <span v-if="index" class="px-1.5 text-fg-muted" aria-hidden="true">·</span>
            <span class="whitespace-nowrap">
              {{ label }}: <bdi>{{ value }}</bdi>
            </span>
          </template>
        </p>
        <p class="mt-1 type-body-s text-fg-muted">
          {{ t('entryWindow.requestedEta', { time: when(request.requested_eta) }) }}
        </p>
      </section>

      <!-- Data sources behind the result -->
      <section
        v-if="sources.length"
        class="flex flex-col gap-3 rounded-control border border-edge bg-subtle p-5"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="type-h3 text-fg">{{ t('entryWindow.sources.title') }}</h3>
          <p class="type-caption text-fg-muted">{{ t('entryWindow.utc') }}</p>
        </div>
        <ul class="grid gap-3 sm:grid-cols-2">
          <li
            v-for="source in sources"
            :key="source.kind"
            class="rounded-control border bg-card p-3"
            :class="source.data_stale ? 'border-status-warning-border' : 'border-edge'"
          >
            <p class="type-strong-s text-fg">
              {{ t(`entryWindow.sources.kinds.${source.kind}`) }}
              <span
                v-if="source.data_stale"
                class="ms-2 rounded-full bg-status-warning-bg px-2 py-0.5 type-caption text-status-warning-fg"
              >
                {{ t('entryWindow.sources.stale') }}
              </span>
            </p>
            <p class="mt-1 type-body-s text-fg">
              <bdi>{{ source.source }}</bdi>
              <template v-if="source.provider_rank">
                · {{ t(`entryWindow.sources.ranks.${source.provider_rank}`) }}
              </template>
            </p>
            <p class="type-caption text-fg-muted">
              {{ t('entryWindow.sources.pulled', { time: when(source.pulled_at) }) }}
              · {{ age(source.pulled_at) }}
            </p>
          </li>
        </ul>
        <AtlAlert v-if="anyStale" tone="warning">{{ t('entryWindow.sources.staleBody') }}</AtlAlert>
      </section>

      <!-- No calculation yet -->
      <section
        v-if="state === 'none'"
        class="rounded-control border border-edge bg-card"
        data-test="no-result"
      >
        <AtlEmptyState :title="t('entryWindow.none.title')" :message="t('entryWindow.none.body')">
          <AtlButton v-if="can('recompute')" :loading="busy === 'recompute'" @click="recompute">
            <AppIcon name="refresh" />
            {{ t('entryWindow.actions.recompute') }}
          </AtlButton>
        </AtlEmptyState>
      </section>

      <AtlAlert
        v-if="stateAlert"
        :tone="stateAlert.tone"
        :title="t(`entryWindow.states.${stateAlert.key}.title`)"
        data-test="state-alert"
      >
        {{ t(`entryWindow.states.${stateAlert.key}.body`) }}
      </AtlAlert>

      <AtlAlert
        v-if="proposal?.status === 'CONFIRMED' && confirmedWindow"
        tone="success"
        :title="t('entryWindow.confirmed.title')"
      >
        {{ range(confirmedWindow.window_start, confirmedWindow.window_end) }} UTC
      </AtlAlert>
      <AtlAlert
        v-else-if="proposal?.status === 'REJECTED'"
        tone="info"
        :title="t('entryWindow.rejected.title')"
      >
        {{ t('entryWindow.rejected.body') }}
      </AtlAlert>

      <AtlAlert v-if="actionError" tone="danger" live="assertive">
        {{ actionError }}
        <div v-if="offerRecompute || offerReload" class="mt-2 flex flex-wrap gap-2">
          <AtlButton
            v-if="offerRecompute"
            size="sm"
            :loading="busy === 'recompute'"
            @click="recompute"
          >
            {{ t('entryWindow.actions.recompute') }}
          </AtlButton>
          <AtlButton v-if="offerReload" size="sm" variant="secondary" @click="reload">
            {{ t('entryWindow.actions.reload') }}
          </AtlButton>
        </div>
      </AtlAlert>

      <!-- Time line of safe windows and blocked periods -->
      <section v-if="strip.length && state !== 'calculating'" class="flex flex-col gap-2">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="type-h3 text-fg">{{ t('entryWindow.strip.title') }}</h3>
          <p class="type-caption text-fg-muted">{{ t('entryWindow.strip.legend') }}</p>
        </div>
        <ol class="flex flex-wrap gap-2" data-test="strip">
          <li
            v-for="piece in strip"
            :key="piece.id"
            class="min-w-36 flex-1 rounded-control border p-2.5"
            :class="
              piece.kind === 'safe'
                ? [
                    'bg-card',
                    piece.id === (confirmedId ?? selectedId)
                      ? 'border-2 border-brand'
                      : 'border-edge-strong',
                  ]
                : 'border-dashed border-edge-strong bg-subtle'
            "
          >
            <p class="type-strong-xs text-fg">{{ range(piece.start, piece.end) }}</p>
            <p class="type-caption text-fg">
              {{ t(`entryWindow.strip.${piece.kind}`) }}
            </p>
            <p v-if="piece.kind === 'blocked'" class="type-caption text-fg-muted">
              {{ constraintName(piece.code) }}
            </p>
          </li>
        </ol>
        <p v-if="proposal?.peak_congestion_score != null" class="type-caption text-fg-muted">
          {{
            t('entryWindow.strip.congestion', {
              value: percent(proposal.peak_congestion_score),
            })
          }}
        </p>
        <p class="type-caption text-fg-muted">{{ t('entryWindow.strip.note') }}</p>
      </section>

      <!-- Proposed windows -->
      <section
        v-if="windows.length && state !== 'calculating'"
        class="overflow-hidden rounded-control border border-edge bg-card"
      >
        <header class="flex h-12 items-center px-4">
          <h3 class="type-h3 text-fg">{{ t('entryWindow.windows.title') }}</h3>
        </header>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[560px] text-start">
            <thead class="border-y border-edge bg-subtle">
              <tr class="h-10">
                <th
                  v-for="column in ['selection', 'start', 'end', 'confidence']"
                  :key="column"
                  scope="col"
                  class="px-4 text-start type-strong-xs whitespace-nowrap text-fg"
                >
                  {{ t(`entryWindow.windows.${column}`) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="w in windows"
                :key="w.id"
                class="h-12 border-b border-edge last:border-0"
                :class="{
                  'bg-brand-tint': w.id === (confirmedId ?? (can('confirm') && selectedId)),
                }"
              >
                <td class="px-4 type-body-s text-fg">
                  <label v-if="can('confirm')" class="inline-flex items-center gap-2">
                    <input
                      v-model="selectedId"
                      type="radio"
                      name="entry-window"
                      :value="w.id"
                      class="size-4 accent-brand"
                    />
                    {{
                      t(
                        w.id === selectedId
                          ? 'entryWindow.windows.selected'
                          : 'entryWindow.windows.select',
                      )
                    }}
                  </label>
                  <span v-else-if="w.id === confirmedId" class="type-strong-s">
                    {{ t('entryWindow.windows.confirmed') }}
                  </span>
                  <span v-else class="text-fg-muted">—</span>
                </td>
                <td class="px-4 type-body-s whitespace-nowrap text-fg">
                  {{ when(w.window_start) }}
                </td>
                <td class="px-4 type-body-s whitespace-nowrap text-fg">{{ when(w.window_end) }}</td>
                <td class="px-4 type-body-s whitespace-nowrap text-fg">
                  {{ confidence(w.confidence) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Decision bar -->
      <section
        v-if="can('confirm') || can('reject') || (can('recompute') && state !== 'none')"
        class="flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-4"
      >
        <div>
          <p v-if="selected && can('confirm')" class="type-strong-m text-fg">
            {{
              t('entryWindow.selected', {
                range: range(selected.window_start, selected.window_end),
              })
            }}
          </p>
          <p class="type-caption text-fg-muted">
            {{ t(can('confirm') ? 'entryWindow.confirmHint' : 'entryWindow.noConfirmHint') }}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <AtlButton
            v-if="can('recompute') && state !== 'none'"
            variant="secondary"
            :loading="busy === 'recompute'"
            :disabled="busy != null && busy !== 'recompute'"
            @click="recompute"
          >
            <AppIcon name="refresh" />
            {{ t('entryWindow.actions.recompute') }}
          </AtlButton>
          <AtlButton
            v-if="can('reject')"
            variant="secondary"
            :disabled="busy != null"
            @click="open('reject')"
          >
            <AppIcon name="x" />
            {{ t('entryWindow.actions.reject') }}
          </AtlButton>
          <AtlButton
            v-if="can('confirm')"
            :disabled="busy != null || !selected"
            @click="open('confirm')"
          >
            <AppIcon name="check" />
            {{ t('entryWindow.actions.confirm') }}
          </AtlButton>
        </div>
      </section>
      <p v-if="session.role !== 'PORT_STAFF'" class="type-caption text-fg-muted">
        {{ t('entryWindow.readOnly') }}
      </p>
    </template>

    <!-- Confirm a window -->
    <AtlDialog
      :visible="dialog === 'confirm'"
      :title="t('entryWindow.dialogs.confirm.title')"
      @update:visible="(v) => !v && (dialog = null)"
    >
      <p v-if="selected" class="type-body-m text-fg">
        {{
          t('entryWindow.dialogs.confirm.body', {
            range: range(selected.window_start, selected.window_end),
            vessel: request?.vessel?.name,
          })
        }}
      </p>
      <p class="type-body-s text-fg-muted">{{ t('entryWindow.dialogs.confirm.next') }}</p>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('entryWindow.dialogs.back')"
          @click="dialog = null"
        />
        <AtlButton :loading="busy === 'confirm'" @click="confirmSelected">
          {{ t('entryWindow.actions.confirm') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- Reject all, or reopen: both need a reason -->
    <AtlDialog
      :visible="dialog === 'reject' || dialog === 'reopen'"
      :title="dialog ? t(`entryWindow.dialogs.${dialog}.title`, { id: request?.id }) : ''"
      @update:visible="(v) => !v && (dialog = null)"
    >
      <form
        id="entry-window-reason"
        class="flex flex-col gap-2"
        novalidate
        @submit.prevent="dialog === 'reject' ? rejectAll() : reopen()"
      >
        <p class="type-body-s text-fg">
          {{ dialog ? t(`entryWindow.dialogs.${dialog}.body`) : '' }}
        </p>
        <label for="entry-window-reason-text" class="type-strong-s text-fg">
          {{ t('entryWindow.reason.label') }}
        </label>
        <textarea
          id="entry-window-reason-text"
          v-model="reason"
          rows="4"
          dir="auto"
          :maxlength="REASON_MAX"
          :class="[inputClasses({ invalid: !!reasonError }), '!h-auto min-h-24 py-3']"
          :aria-invalid="!!reasonError"
          :aria-describedby="reasonError ? 'entry-window-reason-error' : 'entry-window-reason-hint'"
        />
        <p
          v-if="reasonError"
          id="entry-window-reason-error"
          class="type-caption text-status-danger-fg"
        >
          {{ reasonError }}
        </p>
        <p v-else id="entry-window-reason-hint" class="type-caption text-fg-muted">
          {{ t('entryWindow.reason.hint', { count: reason.length, max: REASON_MAX }) }}
        </p>
      </form>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('entryWindow.dialogs.back')"
          @click="dialog = null"
        />
        <AtlButton type="submit" form="entry-window-reason" :loading="busy != null">
          {{ dialog ? t(`entryWindow.actions.${dialog}`) : '' }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('entryWindow.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
