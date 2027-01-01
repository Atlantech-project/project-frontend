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
import AtlSelect from '@/components/ui/AtlSelect.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { useLiveEvent } from '@/app/liveUpdates'
import { useToast } from '@/composables/useToast'
import { resourceKeys } from '@/composables/useResource'
import { useSessionStore } from '@/stores/session'
import { pilots } from '@/features/pilots/pilots'
import { tugboats } from '@/features/tugs/tugboats'
import { berthingRequests } from './requests'
import { fetchPart1Result } from './entryWindow'
import {
  NOTE_MAX,
  canConfirm,
  canRegenerate,
  confirmPlan,
  confirmable,
  fetchRecommendation,
  hours,
  isRunning,
  latestRunNote,
  recommendationPath,
  recommendationState,
  regenerate,
} from './recommendation'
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
const isStaff = computed(() => session.role === 'PORT_STAFF')

const requestQuery = useQuery({
  queryKey: computed(() => keys.detail(id.value)),
  queryFn: () => berthingRequests.get(id.value),
})
const request = requestQuery.data
const requestMissing = computed(
  () => requestQuery.isError.value && toApiError(requestQuery.error.value).status === 404,
)

// The version on screen: null = the current one. An older one is read-only.
const versionNo = ref(null)
watch(id, () => (versionNo.value = null))

// Read only here, while the page is open: each read records a review (FR-RC-12). The key is under
// /berthing-requests, so RECOMMENDATION_READY refreshes it, and only while it is on screen.
const recKey = computed(() => [recommendationPath(id.value), versionNo.value ?? 'current'])
const recQuery = useQuery({
  queryKey: recKey,
  queryFn: () => fetchRecommendation(id.value, versionNo.value),
  enabled: computed(() => isStaff.value),
  retry: (count, err) => toApiError(err).status !== 404 && count < 2,
  refetchOnWindowFocus: false,
  staleTime: Infinity,
})
const rec = recQuery.data
const recMissing = computed(
  () => recQuery.isError.value && toApiError(recQuery.error.value).status === 404,
)

// The confirmed entry window, for the header (reading it records nothing).
const windowQuery = useQuery({
  queryKey: computed(() => [`/berthing-requests/${id.value}/part1-result`]),
  queryFn: () => fetchPart1Result(id.value),
  enabled: computed(() => isStaff.value),
  retry: false,
})
const confirmedWindow = computed(() => {
  const result = windowQuery.data.value
  const wid = result?.proposal?.confirmed_window_id
  return wid == null ? null : (result.windows ?? []).find((w) => w.id === wid)
})

// Names for the ids in the options (berths come with their code).
const tugsQuery = useQuery({
  queryKey: [tugboats.path, 'list', { per_page: 100 }],
  queryFn: () => tugboats.list({ per_page: 100 }),
  enabled: computed(() => isStaff.value),
})
const pilotsQuery = useQuery({
  queryKey: [pilots.path, 'list', { per_page: 100 }],
  queryFn: () => pilots.list({ per_page: 100 }),
  enabled: computed(() => isStaff.value),
})
const tugName = (tug) =>
  tugsQuery.data.value?.items.find((x) => x.id === tug.id)?.name ?? `#${tug.id}`
const pilotName = (pilot) =>
  pilotsQuery.data.value?.items.find((x) => x.id === pilot.id)?.name ?? `#${pilot.id}`

const isPending = computed(
  () =>
    requestQuery.isPending.value ||
    (isStaff.value && recQuery.isPending.value && !recMissing.value),
)
const loadError = computed(() => {
  if (requestQuery.isError.value && !requestMissing.value) return requestQuery.error.value
  if (recQuery.isError.value && !recMissing.value) return recQuery.error.value
  return null
})

const viewingOlder = computed(() => versionNo.value != null)
// Regenerate answered 202: wait for RECOMMENDATION_READY or RUN_FAILED (PART2).
const waiting = ref(false)
// The new calculation found no plan (RUN_FAILED with a null error_category) or failed.
const runEnded = ref(null) // 'no-plan' · 'failed'

const state = computed(() => {
  const base = recommendationState(rec.value, { missing: recMissing.value })
  // The first solve after the window was confirmed has not answered yet.
  if (base === 'none' && request.value?.status === 'ENTRY_WINDOW_CONFIRMED' && !runEnded.value)
    return 'calculating'
  return base
})
const calculating = computed(
  () => waiting.value || isRunning(rec.value) || state.value === 'calculating',
)
const keptNote = computed(() => !viewingOlder.value && latestRunNote(rec.value) === 'kept')

const options = computed(() => rec.value?.options ?? [])
const versions = computed(() => rec.value?.versions ?? [])
const currentVersionNo = computed(() => versions.value[0]?.version_no ?? null)

const mayConfirm = computed(
  () =>
    !waiting.value &&
    canConfirm(request.value, rec.value, session.role, { viewingOlder: viewingOlder.value }),
)
const mayRegenerate = computed(
  () => !waiting.value && !viewingOlder.value && canRegenerate(request.value, session.role),
)

// The option chosen; the first one that can be confirmed by default.
const selectedId = ref(null)
watch(
  [options, mayConfirm],
  () => {
    const pick = options.value.find((o) => o.id === selectedId.value && confirmable(o))
    if (!pick) selectedId.value = options.value.find(confirmable)?.id ?? null
  },
  { immediate: true },
)
const selected = computed(() => options.value.find((o) => o.id === selectedId.value))

// ---- Formatting ----
const ltr = (text) => `\u2066${text}\u2069`
const when = (iso) => `${labels.day(iso)} · ${labels.clock(iso)}`
const range = (start, end) =>
  labels.day(start) === labels.day(end)
    ? `${labels.day(start)} · ${ltr(`${labels.clock(start)}–${labels.clock(end)}`)}`
    : ltr(`${when(start)} – ${when(end)}`)
const pct = (value) =>
  value == null
    ? t('recommendation.options.notAssessed')
    : t('recommendation.options.percent', { value: Math.round(Number(value) * 100) })
const service = (option) =>
  t('recommendation.options.serviceValue', {
    p50: hours(option.service_time_p50_hours),
    p90:
      option.service_time_p90_hours == null
        ? '—'
        : t('recommendation.options.hours', { value: hours(option.service_time_p90_hours) }),
  })
const known = (group, code) =>
  te(`recommendation.${group}.${code}`) ? t(`recommendation.${group}.${code}`) : code
const constraintName = (code) =>
  te(`safety.types.${code}`) ? t(`safety.types.${code}`) : known('constraints', code)
// The version picker: '' is the current version, a number an older one.
const versionChoice = computed({
  get: () => (versionNo.value == null ? '' : String(versionNo.value)),
  set: (value) => (versionNo.value = value === '' ? null : Number(value)),
})
const versionOptions = computed(() =>
  versions.value.map((v) => ({
    value: v.version_no === currentVersionNo.value ? '' : String(v.version_no),
    label: `${versionLabel(v)} · ${
      v.version_no === currentVersionNo.value
        ? t('recommendation.versions.current')
        : t(`status.${v.status}`)
    }`,
  })),
)
const versionLabel = (v) =>
  t('recommendation.versions.label', {
    no: v.version_no,
    source: t(`recommendation.sources.${v.source}`),
    time: when(v.generated_at),
  })

// ---- Regenerate ----
const regenerateOpen = ref(false)
const note = ref('')
const noteError = ref('')
const busy = ref(null)
const actionError = ref('')
const conflict = ref(false)
const reloading = ref(false)
const taken = ref([]) // RESOURCE_UNAVAILABLE: [{ type, id }]

function openRegenerate() {
  note.value = ''
  noteError.value = ''
  actionError.value = ''
  regenerateOpen.value = true
}

async function sendRegenerate() {
  if (note.value.trim().length > NOTE_MAX) {
    noteError.value = t('recommendation.regenerate.tooLong')
    return
  }
  busy.value = 'regenerate'
  try {
    await regenerate(id.value, rec.value?.version ?? null, note.value)
    regenerateOpen.value = false
    runEnded.value = null
    taken.value = []
    waiting.value = true
    toast.success(t('recommendation.done.regenerate', { id: id.value }))
  } catch (err) {
    refused(err)
  } finally {
    busy.value = null
  }
}

// ---- Confirm the plan (FE-061) ----
const confirmOpen = ref(false)
const plan = ref(null)

function openConfirm() {
  actionError.value = ''
  taken.value = []
  confirmOpen.value = true
}

async function sendConfirm() {
  busy.value = 'confirm'
  try {
    plan.value = await confirmPlan(id.value, rec.value.version, selectedId.value)
    confirmOpen.value = false
    toast.success(t('recommendation.done.confirm', { id: id.value }))
    await Promise.all([requestQuery.refetch(), recQuery.refetch()])
    queryClient.invalidateQueries({ queryKey: keys.lists })
  } catch (err) {
    refused(err)
  } finally {
    busy.value = null
  }
}

function refused(err) {
  const problem = toApiError(err)
  if (problem.code === 'VERSION_CONFLICT') {
    regenerateOpen.value = false
    confirmOpen.value = false
    conflict.value = true
    return
  }
  const fields = problem.isValidation ? fieldMessages(problem, i18n) : {}
  if (regenerateOpen.value && fields.context_note) {
    noteError.value = fields.context_note
    return
  }
  regenerateOpen.value = false
  confirmOpen.value = false
  taken.value = problem.code === 'RESOURCE_UNAVAILABLE' ? (problem.problem?.resources ?? []) : []
  actionError.value = Object.values(fields)[0] ?? errorMessage(problem, i18n)
}

const takenLabel = (resource) => {
  const type = t(`recommendation.resources.${resource.type}`, resource.type)
  let name = `#${resource.id}`
  if (resource.type === 'TUG') name = tugName(resource)
  if (resource.type === 'PILOT') name = pilotName(resource)
  if (resource.type === 'BERTH')
    name = options.value.find((o) => o.berth?.id === resource.id)?.berth.code ?? `#${resource.id}`
  return `${type} ${name}`
}

async function reload() {
  reloading.value = true
  try {
    await Promise.all([requestQuery.refetch(), recQuery.refetch()])
    conflict.value = false
    actionError.value = ''
    taken.value = []
  } finally {
    reloading.value = false
  }
}

// ---- Live result (CT-05) ----
const isThis = (data) => String(data?.id) === String(id.value)
useLiveEvent('RECOMMENDATION_READY', (data) => {
  if (!isThis(data)) return
  waiting.value = false
  runEnded.value = null
  if (versionNo.value != null) versionNo.value = null
  else recQuery.refetch()
})
useLiveEvent('RUN_FAILED', (data) => {
  if (!isThis(data) || data.run_type !== 'PART2') return
  waiting.value = false
  // A null error_category means "no plan was found", not a technical failure.
  runEnded.value = data.error_category == null ? 'no-plan' : 'failed'
  recQuery.refetch()
})
watch(id, () => {
  waiting.value = false
  runEnded.value = null
  plan.value = null
  actionError.value = ''
  taken.value = []
})
</script>

<!-- P-38 Recommendation Review (FE-059) with Regenerate, and Confirm the plan (FE-061). Figma
     "P-38 / Recommendation Review / *": the ranked options of the AI Part 2 recommendation (berth,
     times, tugs, pilot, service time, delay risk, rationale and factors), every version, and the
     reasons when no plan was found. Port Authority Staff ask for a new recommendation or confirm
     one option as the plan. Reading it records a review, so it is read only on this page. API
     first: Override (FE-060) is Sprint 7, and the Figma distribution panel has no API yet. -->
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
      :title="t('recommendation.error')"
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
              v-if="mayRegenerate"
              variant="secondary"
              :disabled="busy != null"
              @click="openRegenerate"
            >
              <AppIcon name="refresh" />
              {{ t('recommendation.actions.regenerate') }}
            </AtlButton>
          </div>
        </div>
        <p v-if="confirmedWindow" class="mt-3 type-body-s text-fg">
          {{
            t('recommendation.window', {
              range: range(confirmedWindow.window_start, confirmedWindow.window_end),
            })
          }}
          ·
          <bdi>{{ request.requested_terminal?.name ?? '—' }}</bdi>
        </p>
        <p v-if="rec?.version_no" class="mt-1 type-caption text-fg-muted" data-test="version-line">
          {{
            t('recommendation.versionLine', {
              no: rec.version_no,
              source: t(`recommendation.sources.${rec.source}`),
              status: t(`status.${rec.status}`),
            })
          }}
        </p>
      </section>

      <AtlAlert v-if="!isStaff" tone="info">{{ t('recommendation.readOnly') }}</AtlAlert>

      <!-- Plan confirmed -->
      <AtlAlert
        v-if="plan || request.status === 'PLAN_CONFIRMED'"
        tone="success"
        :title="t('recommendation.confirmed.title')"
        data-test="plan-confirmed"
      >
        {{ t('recommendation.confirmed.body') }}
        <ul v-if="plan?.components?.length" class="mt-2 flex flex-col gap-0.5">
          <li v-for="part in plan.components" :key="part.id">
            {{ t(`recommendation.components.${part.component_type}`, part.component_type) }}
            · {{ range(part.planned_start, part.planned_end) }} UTC
          </li>
        </ul>
      </AtlAlert>

      <!-- Waiting for a calculation -->
      <AtlAlert
        v-if="calculating"
        tone="info"
        :title="t('recommendation.calculating.title')"
        data-test="calculating"
      >
        {{
          t(
            options.length
              ? 'recommendation.calculating.keepBody'
              : 'recommendation.calculating.body',
          )
        }}
      </AtlAlert>
      <AtlAlert
        v-else-if="runEnded === 'no-plan' && options.length"
        tone="warning"
        :title="t('recommendation.runEnded.noPlanTitle')"
      >
        {{ t('recommendation.runEnded.keptBody') }}
      </AtlAlert>
      <AtlAlert
        v-else-if="runEnded === 'failed'"
        tone="danger"
        :title="t('recommendation.runEnded.failedTitle')"
      >
        {{ t('recommendation.runEnded.failedBody') }}
      </AtlAlert>
      <AtlAlert
        v-else-if="keptNote"
        tone="warning"
        :title="t('recommendation.runEnded.noPlanTitle')"
      >
        {{ t('recommendation.runEnded.keptBody') }}
      </AtlAlert>

      <AtlAlert
        v-if="rec?.source === 'FIFO' && options.length"
        tone="warning"
        :title="t('recommendation.fifo.title')"
      >
        {{ t('recommendation.fifo.body') }}
      </AtlAlert>

      <AtlAlert v-if="actionError" tone="danger" live="assertive">
        {{ actionError }}
        <ul v-if="taken.length" class="mt-1 list-inside list-disc" data-test="taken">
          <li v-for="resource in taken" :key="`${resource.type}-${resource.id}`">
            <bdi>{{ takenLabel(resource) }}</bdi>
          </li>
        </ul>
        <p v-if="taken.length" class="mt-1">{{ t('recommendation.takenHint') }}</p>
      </AtlAlert>

      <!-- Nothing yet -->
      <section
        v-if="isStaff && state === 'none' && !calculating"
        class="rounded-control border border-edge bg-card"
      >
        <AtlEmptyState
          :title="t('recommendation.none.title')"
          :message="t('recommendation.none.body')"
        />
      </section>

      <!-- No feasible plan: the reasons -->
      <section
        v-if="(state === 'no-plan' || state === 'failed') && !calculating"
        class="flex flex-col gap-3 rounded-control border border-status-warning-border bg-status-warning-bg p-5"
        data-test="no-plan"
      >
        <h3 class="type-h3 text-fg">
          {{
            t(state === 'failed' ? 'recommendation.failed.title' : 'recommendation.noPlan.title')
          }}
        </h3>
        <p class="type-body-s text-fg">
          {{ t(state === 'failed' ? 'recommendation.failed.body' : 'recommendation.noPlan.body') }}
        </p>
        <ul v-if="rec?.binding_constraints?.length" class="flex flex-col gap-1">
          <li
            v-for="(reason, index) in rec.binding_constraints"
            :key="index"
            class="type-body-s text-fg"
          >
            <span class="type-strong-s">{{ constraintName(reason.constraint_type_code) }}</span>
            · <span dir="auto">{{ reason.detail }}</span>
          </li>
        </ul>
      </section>

      <!-- Versions -->
      <section v-if="versions.length > 1" class="flex flex-wrap items-center gap-2">
        <label for="rec-version" class="type-strong-s text-fg">
          {{ t('recommendation.versions.title') }}
        </label>
        <div class="w-full max-w-md">
          <AtlSelect id="rec-version" v-model="versionChoice" :options="versionOptions" />
        </div>
        <p v-if="viewingOlder" class="type-caption text-fg-muted">
          {{ t('recommendation.versions.olderHint') }}
        </p>
      </section>

      <!-- Ranked options -->
      <section v-if="options.length" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="type-h3 text-fg">{{ t('recommendation.options.title') }}</h3>
          <p class="type-caption text-fg-muted">{{ t('entryWindow.utc') }}</p>
        </div>
        <ol class="grid gap-3 lg:grid-cols-2" data-test="options">
          <li
            v-for="option in options"
            :key="option.id"
            class="flex flex-col gap-2 rounded-control border bg-card p-4"
            :class="
              mayConfirm && option.id === selectedId
                ? 'border-2 border-brand bg-brand-tint'
                : 'border-edge'
            "
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label
                v-if="mayConfirm"
                class="inline-flex items-center gap-2 type-strong-s text-fg"
                :class="{ 'opacity-60': !confirmable(option) }"
              >
                <input
                  v-model="selectedId"
                  type="radio"
                  name="rec-option"
                  :value="option.id"
                  :disabled="!confirmable(option)"
                  class="size-4 accent-brand"
                />
                {{ t('recommendation.options.rank', { rank: option.rank }) }}
              </label>
              <p v-else class="type-strong-s text-fg">
                {{ t('recommendation.options.rank', { rank: option.rank }) }}
              </p>
              <span
                v-if="!option.pilot"
                class="rounded-full bg-status-warning-bg px-2 py-0.5 type-caption text-status-warning-fg"
              >
                {{ t('recommendation.options.noPilot') }}
              </span>
            </div>
            <dl class="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <div>
                <dt class="type-caption text-fg-muted">{{ t('recommendation.options.berth') }}</dt>
                <dd class="type-body-s text-fg">
                  <bdi>{{ option.berth?.code }}</bdi>
                </dd>
              </div>
              <div>
                <dt class="type-caption text-fg-muted">{{ t('recommendation.options.time') }}</dt>
                <dd class="type-body-s text-fg">
                  {{ range(option.planned_start, option.planned_end) }}
                </dd>
              </div>
              <div>
                <dt class="type-caption text-fg-muted">{{ t('recommendation.options.tugs') }}</dt>
                <dd class="type-body-s text-fg">
                  <bdi>{{ option.tugs.length ? option.tugs.map(tugName).join(' + ') : '—' }}</bdi>
                </dd>
              </div>
              <div>
                <dt class="type-caption text-fg-muted">{{ t('recommendation.options.pilot') }}</dt>
                <dd class="type-body-s text-fg">
                  <bdi>{{ option.pilot ? pilotName(option.pilot) : '—' }}</bdi>
                </dd>
              </div>
              <div>
                <dt class="type-caption text-fg-muted">
                  {{ t('recommendation.options.service') }}
                </dt>
                <dd class="type-body-s text-fg">{{ service(option) }}</dd>
              </div>
              <div>
                <dt class="type-caption text-fg-muted">
                  {{ t('recommendation.options.delayRisk') }}
                </dt>
                <dd class="type-body-s text-fg">{{ pct(option.delay_risk) }}</dd>
              </div>
            </dl>
            <p class="type-body-s text-fg">
              <span class="type-strong-s">{{ t('recommendation.options.rationale') }}:</span>
              <bdi dir="auto">{{
                option.rationale || t('recommendation.options.noRationale')
              }}</bdi>
            </p>
            <ul v-if="option.factors?.length" class="flex flex-wrap gap-1.5">
              <li
                v-for="factor in option.factors"
                :key="`${factor.type}-${factor.code}`"
                class="rounded-full border border-edge bg-subtle px-2 py-0.5 type-caption text-fg"
              >
                {{ known('factors', factor.code)
                }}<template v-if="factor.value != null"> · {{ factor.value }}</template>
              </li>
            </ul>
          </li>
        </ol>
        <p class="type-caption text-fg-muted">{{ t('recommendation.options.note') }}</p>
      </section>

      <!-- Decision bar -->
      <section
        v-if="mayConfirm"
        class="flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-4"
      >
        <div>
          <p v-if="selected" class="type-strong-m text-fg">
            {{ t('recommendation.selected', { rank: selected.rank }) }}
          </p>
          <p class="type-caption text-fg-muted">{{ t('recommendation.confirmHint') }}</p>
        </div>
        <AtlButton :disabled="busy != null || !selected" @click="openConfirm">
          <AppIcon name="check" />
          {{ t('recommendation.actions.confirm') }}
        </AtlButton>
      </section>
    </template>

    <!-- Regenerate -->
    <AtlDialog
      :visible="regenerateOpen"
      :title="t('recommendation.regenerate.title', { id })"
      @update:visible="(v) => !v && (regenerateOpen = false)"
    >
      <form
        id="rec-regenerate"
        class="flex flex-col gap-2"
        novalidate
        @submit.prevent="sendRegenerate"
      >
        <p class="type-body-s text-fg">{{ t('recommendation.regenerate.body') }}</p>
        <label for="rec-note" class="type-strong-s text-fg">
          {{ t('recommendation.regenerate.noteLabel') }}
        </label>
        <textarea
          id="rec-note"
          v-model="note"
          rows="3"
          dir="auto"
          :maxlength="NOTE_MAX"
          :class="[inputClasses({ invalid: !!noteError }), '!h-auto min-h-20 py-3']"
          :aria-invalid="!!noteError"
          :aria-describedby="noteError ? 'rec-note-error' : 'rec-note-hint'"
        />
        <p v-if="noteError" id="rec-note-error" class="type-caption text-status-danger-fg">
          {{ noteError }}
        </p>
        <p v-else id="rec-note-hint" class="type-caption text-fg-muted">
          {{ t('recommendation.regenerate.noteHint', { count: note.length, max: NOTE_MAX }) }}
        </p>
      </form>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('entryWindow.dialogs.back')"
          @click="regenerateOpen = false"
        />
        <AtlButton type="submit" form="rec-regenerate" :loading="busy === 'regenerate'">
          {{ t('recommendation.actions.regenerate') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- Confirm the plan -->
    <AtlDialog
      :visible="confirmOpen"
      :title="t('recommendation.confirm.title', { id })"
      @update:visible="(v) => !v && (confirmOpen = false)"
    >
      <p v-if="selected" class="type-body-m text-fg">
        {{
          t('recommendation.confirm.body', {
            rank: selected.rank,
            berth: selected.berth?.code,
            range: range(selected.planned_start, selected.planned_end),
          })
        }}
      </p>
      <AtlAlert tone="warning">{{ t('recommendation.confirm.warning') }}</AtlAlert>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('entryWindow.dialogs.back')"
          @click="confirmOpen = false"
        />
        <AtlButton :loading="busy === 'confirm'" @click="sendConfirm">
          {{ t('recommendation.actions.confirm') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('recommendation.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
