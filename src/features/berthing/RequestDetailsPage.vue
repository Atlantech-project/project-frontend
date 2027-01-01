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
import {
  CONFIRM_ACTIONS,
  EDITABLE_STATUSES,
  REASON_ACTIONS,
  REASON_MAX,
  actionsFor,
  berthingRequests,
  decide,
  lastChangeTo,
} from './requests'
import { REVIEW_STATUSES } from './entryWindow'
import { RECOMMENDATION_STATUSES } from './recommendation'
import { useRequestLabels } from './useRequestLabels'

const i18n = useI18n()
const { t } = i18n
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const labels = useRequestLabels()
const toast = useToast()
const queryClient = useQueryClient()
const keys = resourceKeys(berthingRequests.path)

const id = computed(() => route.params.id)
// Not seeded from the list: list rows carry no status_history, and the timeline needs it.
const {
  data: request,
  isPending,
  isError,
  error,
  refetch,
} = useQuery({
  queryKey: computed(() => keys.detail(id.value)),
  queryFn: () => berthingRequests.get(id.value),
})
const notFound = computed(() => isError.value && toApiError(error.value).status === 404)

const actions = computed(() => actionsFor(request.value, session.user))
const decisions = computed(() => actions.value.filter((a) => a !== 'cancel'))
const canCancel = computed(() => actions.value.includes('cancel'))
const canEdit = computed(
  () =>
    session.role === 'PORT_STAFF' &&
    EDITABLE_STATUSES.includes(request.value?.status) &&
    router.hasRoute('berthing-request-edit'),
)
const canReviewWindows = computed(
  () => REVIEW_STATUSES.includes(request.value?.status) && router.hasRoute('berthing-entry-window'),
)
const canReviewRecommendation = computed(
  () =>
    RECOMMENDATION_STATUSES.includes(request.value?.status) &&
    router.hasRoute('berthing-recommendation'),
)
const afterPlan = computed(() => ['PLAN_CONFIRMED', 'COMPLETED'].includes(request.value?.status))
const isCreator = computed(() => request.value?.submitted_by === session.user?.id)

const history = computed(() => request.value?.status_history ?? [])
const customs = computed(() => lastChangeTo(request.value, 'CUSTOMS_APPROVED'))
const returned = computed(() =>
  request.value?.status === 'NEEDS_REVISION' ? lastChangeTo(request.value, 'NEEDS_REVISION') : null,
)
const closedReason = computed(() =>
  ['REJECTED', 'CANCELLED'].includes(request.value?.status)
    ? lastChangeTo(request.value, request.value.status)
    : null,
)

// ---- Decisions ----
const busy = ref(null)
const actionError = ref('')
const manifestBlocked = ref(false)
const conflict = ref(false)
const reloading = ref(false)

// Return, Reject and Cancel ask for a reason first.
const reasonFor = ref(null)
// Departure asks once more, without a reason.
const confirmFor = ref(null)
const reason = ref('')
const reasonError = ref('')

function start(action) {
  actionError.value = ''
  manifestBlocked.value = false
  if (CONFIRM_ACTIONS.includes(action)) confirmFor.value = action
  else if (REASON_ACTIONS.includes(action)) {
    reason.value = ''
    reasonError.value = ''
    reasonFor.value = action
  } else run(action)
}

function confirmReason() {
  const text = reason.value.trim()
  if (!text) reasonError.value = t('requestDetails.reason.required')
  else if (text.length > REASON_MAX) reasonError.value = t('requestDetails.reason.tooLong')
  else run(reasonFor.value, text)
}

async function run(action, text) {
  busy.value = action
  try {
    const record = await decide(request.value.id, action, {
      version: request.value.version,
      reason: text,
    })
    const { part1_run: run, ...saved } = record
    queryClient.setQueryData(keys.detail(id.value), saved)
    queryClient.invalidateQueries({ queryKey: keys.lists })
    reasonFor.value = null
    confirmFor.value = null
    if (run) calculating.value = true
    toast.success(t(`requestDetails.done.${action}`, { id: saved.id }))
  } catch (err) {
    refused(err)
  } finally {
    busy.value = null
  }
}

function refused(err) {
  const problem = toApiError(err)
  confirmFor.value = null
  if (problem.code === 'VERSION_CONFLICT') {
    reasonFor.value = null
    conflict.value = true
    return
  }
  const fields = problem.isValidation ? fieldMessages(problem, i18n) : {}
  if (reasonFor.value && fields.reason) {
    reasonError.value = fields.reason
    return
  }
  reasonFor.value = null
  // 422 on `manifest`: a container line of the ACTIVE BAPLIE file is incomplete (P3-H8).
  manifestBlocked.value = 'manifest' in fields
  actionError.value = Object.values(fields)[0] ?? errorMessage(problem, i18n)
}

async function reload() {
  reloading.value = true
  try {
    await refetch()
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

// ---- Entry windows after customs approval (CT-05) ----
// The AI's Part 1 run answers by SSE: ENTRY_WINDOW_READY or RUN_FAILED (PART1).
const calculating = ref(false)
const windowResult = ref(null)
const isThis = (data) => String(data?.id) === String(id.value)
useLiveEvent('ENTRY_WINDOW_READY', (data) => {
  if (!isThis(data)) return
  calculating.value = false
  windowResult.value = { ok: true, outcome: data.outcome }
})
useLiveEvent('RUN_FAILED', (data) => {
  if (!isThis(data) || data.run_type !== 'PART1') return
  calculating.value = false
  windowResult.value = { ok: false, category: data.error_category }
})
watch(id, () => {
  calculating.value = false
  windowResult.value = null
  actionError.value = ''
})

const panelTitle = computed(() => {
  const status = request.value?.status
  if (['PLAN_CONFIRMED', 'COMPLETED'].includes(status)) return t('requestDetails.departure.title')
  if (['PRELIMINARY_APPROVED', 'CUSTOMS_APPROVED'].includes(status) || customs.value)
    return t('requestDetails.customs.title')
  return t('requestDetails.decision.title')
})

const number = (value) =>
  value == null || value === '' ? '—' : String(Number(value)).replace(/\.0+$/, '')
const metres = (value) =>
  value == null ? '—' : t('requestDetails.units.metres', { value: number(value) })
const tonnes = (value) =>
  value == null ? '—' : t('requestDetails.units.tonnes', { value: number(value) })

const vesselFacts = computed(() => {
  const v = request.value?.vessel ?? {}
  return [
    ['vesselName', v.name],
    ['imo', v.imo_number],
    ['callSign', v.call_sign],
    ['vesselType', v.vessel_type?.name],
    ['loa', metres(v.loa)],
    ['beam', metres(v.beam)],
    ['maxDraft', metres(v.max_draft)],
    ['flag', v.flag_state],
  ]
})
const callFacts = computed(() => {
  const r = request.value ?? {}
  return [
    ['voyage', r.carrier_voyage_number],
    [
      'eta',
      r.requested_eta
        ? `${labels.day(r.requested_eta)} · ${labels.clock(r.requested_eta)} UTC`
        : null,
    ],
    ['arrivalDraft', metres(r.arrival_draft)],
    ['departureDraft', metres(r.departure_draft)],
    ['previousPort', r.previous_port],
    ['nextPort', r.next_port],
    ['grossTonnage', tonnes(r.gross_tonnage)],
    ['deadweight', tonnes(r.deadweight_tonnes)],
    ['blockCoefficient', number(r.block_coefficient)],
    ['containers', r.loading_container_count == null ? null : number(r.loading_container_count)],
    ['egmsw', r.egmsw_trip_number],
  ]
})

const actionButton = {
  'preliminary-approval': { icon: 'check', variant: 'primary' },
  'customs-approval': { icon: 'shieldcheck', variant: 'primary' },
  resubmit: { icon: 'arrowup', variant: 'primary' },
  return: { icon: 'arrowleft', variant: 'secondary' },
  reject: { icon: 'x', variant: 'secondary' },
  departure: { icon: 'ship', variant: 'primary' },
}
</script>

<!-- P-36 Berthing Request Details (FE-056), Figma "P-36 / Berthing Request Details / *": one
     request with its vessel and call details, the status timeline and the decision available in
     its status: preliminary approval, return for revision, reject, resubmit, cancel and customs
     approval. After customs approval the page waits for the entry-window result on the live
     stream (CT-05). Write actions are Port Authority Staff only; everyone else reads. -->
<template>
  <div class="flex flex-col gap-4">
    <RouterLink
      :to="{ name: 'berthing-requests' }"
      class="inline-flex w-fit items-center gap-1.5 type-label-m text-fg-link hover:underline"
    >
      <AppIcon name="arrowleft" class="rtl:rotate-180" />
      {{ t('requestDetails.back') }}
    </RouterLink>

    <AtlLoadingState v-if="isPending" :rows="6" />
    <AtlEmptyState
      v-else-if="notFound"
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
      v-else-if="isError"
      :title="t('requestDetails.error')"
      :message="errorMessage(error, i18n)"
      retryable
      @retry="refetch()"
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
            <RouterLink
              v-if="router.hasRoute('baplie-files')"
              :to="{ name: 'baplie-files', query: { request: request.id } }"
              class="inline-flex h-10 items-center gap-1.5 px-2 type-label-m text-fg-link hover:underline"
            >
              <AppIcon name="file" />
              {{ t('requestDetails.baplieFiles') }}
            </RouterLink>
            <RouterLink
              v-if="canReviewWindows"
              :to="{ name: 'berthing-entry-window', params: { id: request.id } }"
              class="inline-flex h-10 items-center gap-1.5 px-2 type-label-m text-fg-link hover:underline"
            >
              <AppIcon name="calendar" />
              {{ t('requestDetails.reviewWindows') }}
            </RouterLink>
            <RouterLink
              v-if="canReviewRecommendation"
              :to="{ name: 'berthing-recommendation', params: { id: request.id } }"
              class="inline-flex h-10 items-center gap-1.5 px-2 type-label-m text-fg-link hover:underline"
            >
              <AppIcon name="sparkles" />
              {{ t('requestDetails.reviewRecommendation') }}
            </RouterLink>
            <AtlButton
              v-if="canEdit"
              variant="secondary"
              @click="router.push({ name: 'berthing-request-edit', params: { id: request.id } })"
            >
              <AppIcon name="pencil" />
              {{ t('requestDetails.edit') }}
            </AtlButton>
            <AtlButton
              v-if="canCancel"
              variant="secondary"
              :disabled="busy != null"
              @click="start('cancel')"
            >
              <AppIcon name="x" />
              {{ t('requestDetails.actions.cancel') }}
            </AtlButton>
          </div>
        </div>
        <dl class="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt class="type-caption text-fg-muted">{{ t('requestDetails.fields.terminal') }}</dt>
            <dd class="type-body-m text-fg">
              <bdi>{{
                request.requested_terminal?.name ?? `#${request.requested_terminal_id}`
              }}</bdi>
            </dd>
          </div>
          <div>
            <dt class="type-caption text-fg-muted">{{ t('requestDetails.fields.source') }}</dt>
            <dd class="type-body-m text-fg">{{ t(`requestDetails.sources.${request.source}`) }}</dd>
          </div>
          <div>
            <dt class="type-caption text-fg-muted">{{ t('requestDetails.fields.createdBy') }}</dt>
            <dd class="type-body-m text-fg">
              <bdi>{{ request.submitter?.name ?? '—' }}</bdi>
            </dd>
          </div>
          <div>
            <dt class="type-caption text-fg-muted">{{ t('requestDetails.fields.created') }}</dt>
            <dd class="type-body-m text-fg">
              {{ labels.day(request.created_at) }} · {{ labels.clock(request.created_at) }} UTC
            </dd>
          </div>
        </dl>
      </section>

      <AtlAlert v-if="returned" tone="warning" :title="t('requestDetails.returned.title')">
        <span dir="auto">{{ returned.note || t('requestDetails.returned.noReason') }}</span>
      </AtlAlert>
      <AtlAlert
        v-if="closedReason"
        tone="info"
        :title="t(`requestDetails.closed.${request.status}`)"
      >
        <span dir="auto">{{ closedReason.note || '—' }}</span>
      </AtlAlert>

      <!-- Vessel and call -->
      <section class="rounded-control border border-edge bg-subtle p-5">
        <h3 class="type-h3 text-fg">{{ t('requestDetails.vessel.title') }}</h3>
        <dl class="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="[key, value] in vesselFacts" :key="key">
            <dt class="type-caption text-fg-muted">{{ t(`requestDetails.fields.${key}`) }}</dt>
            <dd class="type-body-m text-fg">
              <bdi>{{ value || '—' }}</bdi>
            </dd>
          </div>
        </dl>
        <h3 class="mt-5 type-h3 text-fg">{{ t('requestDetails.call.title') }}</h3>
        <dl class="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="[key, value] in callFacts" :key="key">
            <dt class="type-caption text-fg-muted">{{ t(`requestDetails.fields.${key}`) }}</dt>
            <dd class="type-body-m text-fg">
              <bdi>{{ value || '—' }}</bdi>
            </dd>
          </div>
        </dl>
        <div v-if="request.cargo?.length" class="mt-5">
          <h3 class="type-strong-m text-fg">{{ t('requestDetails.cargo.title') }}</h3>
          <ul class="mt-2 flex flex-col gap-1">
            <li v-for="(line, index) in request.cargo" :key="index" class="type-body-s text-fg">
              {{
                t('requestDetails.cargo.line', {
                  operation: t(`requestDetails.cargo.operations.${line.operation}`),
                  quantity: number(line.quantity),
                  unit: t(`requestDetails.cargo.units.${line.quantity_unit}`),
                  type: line.cargo_type_id,
                })
              }}
            </li>
          </ul>
        </div>
      </section>

      <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <!-- Timeline -->
        <section class="overflow-hidden rounded-control border border-edge bg-card">
          <header class="flex h-12 items-center justify-between gap-3 px-4">
            <h3 class="type-h3 text-fg">{{ t('requestDetails.timeline.title') }}</h3>
            <p class="type-caption text-fg-muted">{{ t('requestDetails.timeline.order') }}</p>
          </header>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[520px] text-start">
              <thead class="border-y border-edge bg-subtle">
                <tr class="h-10">
                  <th
                    v-for="column in ['from', 'to', 'by', 'at']"
                    :key="column"
                    scope="col"
                    class="px-4 text-start type-strong-xs whitespace-nowrap text-fg"
                  >
                    {{ t(`requestDetails.timeline.${column}`) }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(row, index) in history"
                  :key="index"
                  class="border-b border-edge last:border-0"
                  :class="{ 'bg-subtle': index === history.length - 1 }"
                >
                  <td class="px-4 py-2.5 type-body-s text-fg-muted">
                    {{ row.from_status ? t(`status.${row.from_status}`) : '—' }}
                  </td>
                  <td class="px-4 py-2.5">
                    <p class="type-strong-s text-fg">{{ t(`status.${row.to_status}`) }}</p>
                    <p v-if="row.note" class="type-caption text-fg-muted" dir="auto">
                      {{ row.note }}
                    </p>
                  </td>
                  <td class="px-4 py-2.5 type-body-s whitespace-nowrap text-fg">
                    <bdi>{{ row.changed_by?.name ?? t('requestDetails.timeline.system') }}</bdi>
                  </td>
                  <td class="px-4 py-2.5 type-body-s whitespace-nowrap text-fg">
                    {{ labels.day(row.changed_at) }}
                    <span class="block type-caption text-fg-muted">
                      {{ labels.clock(row.changed_at) }} UTC
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Decision / customs panel -->
        <section class="flex flex-col gap-3 rounded-control border border-edge bg-subtle p-5">
          <h3 class="type-h3 text-fg">{{ panelTitle }}</h3>

          <template v-if="customs && !afterPlan">
            <p class="type-body-s text-fg">
              {{
                t('requestDetails.customs.recorded', {
                  name: customs.changed_by?.name ?? t('requestDetails.timeline.system'),
                  time: `${labels.day(customs.changed_at)} · ${labels.clock(customs.changed_at)} UTC`,
                })
              }}
            </p>
          </template>
          <p v-else class="type-body-s text-fg">
            {{ t(`requestDetails.panel.${request.status}`, t('requestDetails.panel.other')) }}
          </p>

          <AtlAlert v-if="calculating" tone="info" :title="t('requestDetails.customs.calculating')">
            {{ t('requestDetails.customs.calculatingBody') }}
          </AtlAlert>
          <AtlAlert
            v-else-if="windowResult"
            :tone="windowResult.ok ? 'success' : 'danger'"
            :title="
              t(windowResult.ok ? 'requestDetails.customs.ready' : 'requestDetails.customs.failed')
            "
          >
            {{
              windowResult.ok
                ? t(
                    `requestDetails.customs.outcomes.${windowResult.outcome}`,
                    t('requestDetails.customs.readyBody'),
                  )
                : t('requestDetails.customs.failedBody')
            }}
          </AtlAlert>

          <AtlAlert v-if="actionError" tone="danger" live="assertive">
            {{ actionError }}
            <p v-if="manifestBlocked" class="mt-1">{{ t('requestDetails.customs.fixManifest') }}</p>
          </AtlAlert>

          <div v-if="decisions.length" class="flex flex-col items-start gap-2">
            <AtlButton
              v-for="action in decisions"
              :key="action"
              :variant="actionButton[action].variant"
              :loading="busy === action"
              :disabled="busy != null && busy !== action"
              @click="start(action)"
            >
              <AppIcon
                :name="actionButton[action].icon"
                :class="{ 'rtl:rotate-180': action === 'return' }"
              />
              {{ t(`requestDetails.actions.${action}`) }}
            </AtlButton>
          </div>
          <p
            v-else-if="
              request.status === 'NEEDS_REVISION' && session.role === 'PORT_STAFF' && !isCreator
            "
            class="type-caption text-fg-muted"
          >
            {{ t('requestDetails.panel.creatorOnly') }}
          </p>
          <p v-if="session.role !== 'PORT_STAFF'" class="type-caption text-fg-muted">
            {{ t('requestDetails.panel.readOnly') }}
          </p>
        </section>
      </div>
    </template>

    <!-- Reason for return, reject and cancel -->
    <AtlDialog
      :visible="reasonFor != null"
      :title="reasonFor ? t(`requestDetails.reason.titles.${reasonFor}`, { id: request?.id }) : ''"
      @update:visible="(open) => !open && (reasonFor = null)"
    >
      <form id="reason-form" class="flex flex-col gap-2" novalidate @submit.prevent="confirmReason">
        <p class="type-body-s text-fg">
          {{ reasonFor ? t(`requestDetails.reason.bodies.${reasonFor}`) : '' }}
        </p>
        <label for="decision-reason" class="type-strong-s text-fg">
          {{ t('requestDetails.reason.label') }}
        </label>
        <textarea
          id="decision-reason"
          v-model="reason"
          rows="4"
          dir="auto"
          :maxlength="REASON_MAX"
          :class="[inputClasses({ invalid: !!reasonError }), '!h-auto min-h-24 py-3']"
          :aria-invalid="!!reasonError"
          :aria-describedby="reasonError ? 'decision-reason-error' : 'decision-reason-hint'"
        />
        <p v-if="reasonError" id="decision-reason-error" class="type-caption text-status-danger-fg">
          {{ reasonError }}
        </p>
        <p v-else id="decision-reason-hint" class="type-caption text-fg-muted">
          {{ t('requestDetails.reason.hint', { count: reason.length, max: REASON_MAX }) }}
        </p>
      </form>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('requestDetails.reason.back')"
          @click="reasonFor = null"
        />
        <AtlButton type="submit" form="reason-form" :loading="busy != null">
          {{ reasonFor ? t(`requestDetails.actions.${reasonFor}`) : '' }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- Departure: one more question, no reason -->
    <AtlDialog
      :visible="confirmFor != null"
      :title="
        confirmFor ? t(`requestDetails.confirm.${confirmFor}.title`, { id: request?.id }) : ''
      "
      @update:visible="(open) => !open && (confirmFor = null)"
    >
      <p class="type-body-m text-fg">
        {{ confirmFor ? t(`requestDetails.confirm.${confirmFor}.body`) : '' }}
      </p>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('requestDetails.reason.back')"
          @click="confirmFor = null"
        />
        <AtlButton :loading="busy != null" @click="run(confirmFor)">
          {{ confirmFor ? t(`requestDetails.actions.${confirmFor}`) : '' }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('requestDetails.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
