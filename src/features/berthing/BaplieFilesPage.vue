<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlSelect from '@/components/ui/AtlSelect.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { useToast } from '@/composables/useToast'
import { invalidateResource, useResourceList } from '@/composables/useResource'
import {
  CLOSED_REQUEST_STATUSES,
  EMPTY_FILTERS,
  EXTENSIONS,
  FILE_STATUSES,
  PAGE_SIZE,
  PARSE_STATUSES,
  baplieFiles,
  baplieIssues,
  fileParams,
  fileProblem,
  isFiltered,
  uploadBaplie,
  withdrawBaplie,
} from './baplie'
import { berthingRequests } from './requests'
import { useRequestLabels } from './useRequestLabels'

const i18n = useI18n()
const { t } = i18n
const route = useRoute()
const router = useRouter()
const labels = useRequestLabels()
const toast = useToast()
const queryClient = useQueryClient()

// ---- List ----
// P-36 links here with ?request=<id> to show that request's files.
const filters = reactive({ ...EMPTY_FILTERS, request: String(route.query.request ?? '') })
const page = ref(1)
watch(filters, () => (page.value = 1))
const filtered = computed(() => isFiltered(filters))
function clearFilters() {
  Object.assign(filters, EMPTY_FILTERS)
  if (route.query.request) router.replace({ query: {} })
}

const params = computed(() => fileParams({ ...filters, page: page.value }))
const { items, meta, isPending, isError, error, isFetching, refetch } = useResourceList(
  baplieFiles,
  params,
)
const total = computed(() => meta.value?.total ?? items.value.length)
const lastPage = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const firstRow = computed(() => (page.value - 1) * PAGE_SIZE + 1)
const lastRow = computed(() => firstRow.value + items.value.length - 1)

const statusOptions = computed(() => [
  { value: '', label: t('baplie.filters.allStatuses') },
  ...FILE_STATUSES.map((value) => ({ value, label: t(`status.${value}`) })),
])
const parseOptions = computed(() => [
  { value: '', label: t('baplie.filters.allParse') },
  ...PARSE_STATUSES.map((value) => ({ value, label: t(`baplie.parse.${value}`) })),
])

const columns = ['file', 'vessel', 'uploaded', 'processing', 'actions']
const canOpenRequest = router.hasRoute('berthing-request')

// One line under the parse badge: what the parser found, or why it stopped.
function processing(file) {
  const run = file.latest_parse_run
  const counts = file.issue_counts ?? { error: 0, warning: 0 }
  if (file.parse_status === 'PENDING')
    return t(run?.status === 'RUNNING' ? 'baplie.detail.running' : 'baplie.detail.queued')
  if (file.parse_status === 'FAILED')
    return t(`baplie.errorCategories.${run?.error_category ?? 'INTERNAL_ERROR'}`)
  const parts = []
  if (run?.container_count != null)
    parts.push(t('baplie.detail.containers', { count: run.container_count }, run.container_count))
  if (counts.error) parts.push(t('baplie.detail.errors', { count: counts.error }, counts.error))
  if (counts.warning)
    parts.push(t('baplie.detail.warnings', { count: counts.warning }, counts.warning))
  if (file.parse_status === 'QUARANTINED') parts.unshift(t('baplie.detail.quarantined'))
  return parts.join(' · ') || t('baplie.detail.clean')
}
const issueCount = (file) => (file.issue_counts?.error ?? 0) + (file.issue_counts?.warning ?? 0)

// ---- Upload ----
const picker = ref(null)
const dragging = ref(false)
const upload = reactive({
  open: false,
  file: null,
  request: '',
  busy: false,
  fileError: '',
  requestError: '',
  error: '',
  mustChoose: false,
})

// Open requests to link a file to; the header usually chooses it by itself (P3-H2).
const { items: requests } = useResourceList(berthingRequests, { page: 1, per_page: 100 })
const requestOptions = computed(() => [
  { value: '', label: t('baplie.upload.auto'), disabled: upload.mustChoose },
  ...requests.value
    .filter((r) => !CLOSED_REQUEST_STATUSES.includes(r.status))
    .map((r) => ({
      value: String(r.id),
      label: t('baplie.upload.requestOption', {
        id: r.id,
        vessel: r.vessel?.name ?? '',
        voyage: r.carrier_voyage_number ?? '—',
      }),
    })),
])

// There is no file name (backend reply, Sprint 5): a file is named from its vessel, its
// request's voyage and its upload time, "BAPLIE · DELTA HOPE · voyage 041E · 09 Oct 14:20".
const voyages = computed(() => new Map(requests.value.map((r) => [r.id, r.carrier_voyage_number])))
function fileLabel(file) {
  const voyage = voyages.value.get(file.berthing_request_id)
  // Each part is isolated so Latin names and Arabic dates keep their order in either direction.
  const own = (text) => `\u2068${text}\u2069`
  return t(voyage ? 'baplie.table.label' : 'baplie.table.labelNoVoyage', {
    vessel: own(file.vessel?.name ?? '—'),
    voyage: own(voyage),
    day: own(labels.day(file.uploaded_at)),
    time: own(labels.clock(file.uploaded_at)),
  })
}

function startUpload(file) {
  Object.assign(upload, {
    open: true,
    file,
    request: /^\d+$/.test(filters.request) ? filters.request : '',
    busy: false,
    requestError: '',
    error: '',
    mustChoose: false,
    fileError: '',
  })
  const problem = fileProblem(file)
  if (problem) upload.fileError = t(`baplie.upload.fileProblems.${problem}`)
}
function picked(event) {
  const [file] = event.target.files ?? []
  event.target.value = ''
  if (file) startUpload(file)
}
function dropped(event) {
  dragging.value = false
  const [file] = event.dataTransfer?.files ?? []
  if (file) startUpload(file)
}

async function send() {
  if (upload.fileError || !upload.file) return
  if (upload.mustChoose && !upload.request) {
    upload.requestError = t('baplie.upload.chooseRequest')
    return
  }
  upload.busy = true
  upload.error = ''
  upload.requestError = ''
  try {
    const saved = await uploadBaplie(upload.file, upload.request || null)
    upload.open = false
    invalidateResource(queryClient, baplieFiles.path)
    toast.success(t('baplie.upload.done', { id: saved.berthing_request_id }))
  } catch (err) {
    const problem = toApiError(err)
    const fields = problem.isValidation ? fieldMessages(problem, i18n) : {}
    if (fields.berthing_request_id) {
      // No open request (or several) matches the file header: staff choose it (FR-BQ-02).
      const keys = problem.fieldErrors.berthing_request_id ?? []
      upload.mustChoose = keys.some((key) => /matching_request/.test(key)) || upload.mustChoose
      upload.requestError = fields.berthing_request_id
    } else if (fields.file) {
      upload.fileError = fields.file
    } else {
      // A 409 names its rule in message_key (backend PR 126); `detail` is English only.
      upload.error = errorMessage(problem, i18n)
    }
  } finally {
    upload.busy = false
  }
}
const sizeLabel = (bytes) =>
  bytes >= 1024 * 1024
    ? t('baplie.upload.megabytes', { value: (bytes / 1024 / 1024).toFixed(1) })
    : t('baplie.upload.kilobytes', { value: Math.max(1, Math.round(bytes / 1024)) })

// ---- Issues ----
const issues = reactive({ open: false, file: null, items: [], loading: false, error: '' })
async function showIssues(file) {
  Object.assign(issues, { open: true, file, items: [], loading: true, error: '' })
  try {
    issues.items = (await baplieIssues(file.id)).items
  } catch (err) {
    issues.error = errorMessage(err, i18n)
  } finally {
    issues.loading = false
  }
}

// ---- Withdraw ----
const withdrawing = reactive({ file: null, busy: false, error: '' })
const conflict = ref(false)
function askWithdraw(file) {
  Object.assign(withdrawing, { file, busy: false, error: '' })
}
async function confirmWithdraw() {
  withdrawing.busy = true
  try {
    await withdrawBaplie(withdrawing.file.id, withdrawing.file.version)
    toast.success(t('baplie.withdraw.done', { id: withdrawing.file.id }))
    withdrawing.file = null
    invalidateResource(queryClient, baplieFiles.path)
  } catch (err) {
    const problem = toApiError(err)
    if (problem.code === 'VERSION_CONFLICT') {
      withdrawing.file = null
      conflict.value = true
      return
    }
    withdrawing.error = errorMessage(problem, i18n)
  } finally {
    withdrawing.busy = false
  }
}
async function reload() {
  await refetch()
  conflict.value = false
}
</script>

<!-- P-31 BAPLIE Files (FE-052), Figma "P-31 / BAPLIE Files / *": upload a stowage file (drag and
     drop or choose), linked to its berthing request from the file header (P3-H2) or by hand,
     and follow its parse on the list, which reloads by itself on BAPLIE_PARSED / RUN_FAILED
     (CT-05). A file uploaded by mistake is withdrawn; a corrected one is uploaded again and the
     old one becomes Replaced. The API returns no file name, so files are shown by number. -->
<template>
  <div class="flex flex-col gap-4">
    <p class="type-body-l text-fg-muted">{{ t('baplie.intro') }}</p>

    <div
      class="flex flex-col items-center gap-2 rounded-control border-2 border-dashed px-6 py-7 text-center transition-colors"
      :class="dragging ? 'border-edge-focus bg-card' : 'border-edge bg-subtle'"
      data-dropzone
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="dropped"
    >
      <p class="type-h3 text-fg">{{ t('baplie.drop.title') }}</p>
      <i18n-t keypath="baplie.drop.hint" tag="p" class="type-caption text-fg-muted">
        <template #types>
          <bdi dir="ltr">{{ EXTENSIONS.join(' · ') }}</bdi>
        </template>
      </i18n-t>
      <AtlButton class="mt-1" @click="picker?.click()">
        <AppIcon name="upload" />
        {{ t('baplie.drop.choose') }}
      </AtlButton>
      <input
        ref="picker"
        type="file"
        class="sr-only"
        tabindex="-1"
        :accept="EXTENSIONS.join(',')"
        data-file-input
        @change="picked"
      />
    </div>

    <form
      class="flex flex-wrap items-start gap-3 rounded-control border border-edge bg-subtle p-3"
      role="search"
      @submit.prevent
    >
      <div class="min-w-[160px] flex-1">
        <AtlField id="baplie-status" :label="t('baplie.filters.status')">
          <AtlSelect id="baplie-status" v-model="filters.status" :options="statusOptions" />
        </AtlField>
      </div>
      <div class="min-w-[160px] flex-1">
        <AtlField id="baplie-parse" :label="t('baplie.filters.parse')">
          <AtlSelect id="baplie-parse" v-model="filters.parse" :options="parseOptions" />
        </AtlField>
      </div>
      <div class="w-[160px]">
        <AtlInput
          id="baplie-request"
          v-model="filters.request"
          inputmode="numeric"
          :label="t('baplie.filters.request')"
          :placeholder="t('baplie.filters.requestPlaceholder')"
          autocomplete="off"
        />
      </div>
      <div class="self-end pb-0.5">
        <AtlButton
          variant="secondary"
          :label="t('baplie.filters.clear')"
          :disabled="!filtered"
          @click="clearFilters"
        />
      </div>
    </form>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-12 items-center justify-between gap-3 px-4">
        <h2 class="type-h3 text-fg">{{ t('baplie.table.title') }}</h2>
        <p class="type-caption text-fg-muted">{{ t('baplie.table.utc') }}</p>
      </header>

      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState :rows="5" /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('baplie.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'baplie.empty.filteredTitle' : 'baplie.empty.title')"
          :message="t(filtered ? 'baplie.empty.filteredBody' : 'baplie.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('baplie.filters.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <template v-else>
        <div class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
          <table class="w-full min-w-[920px] text-start">
            <thead class="border-y border-edge bg-subtle">
              <tr class="h-11">
                <th
                  v-for="column in columns"
                  :key="column"
                  scope="col"
                  class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
                >
                  {{ t(`baplie.table.${column}`) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="file in items"
                :key="file.id"
                class="border-b border-edge last:border-0"
                :class="{ 'text-fg-muted': file.status === 'WITHDRAWN' }"
                :data-file="file.id"
              >
                <td class="px-4 py-3 align-top">
                  <p class="type-strong-s text-fg" data-file-label>
                    {{ fileLabel(file) }}
                  </p>
                  <p class="mt-1 flex flex-wrap items-center gap-1.5 type-caption text-fg-muted">
                    <span>{{ t('baplie.table.number', { id: file.id }) }}</span>
                    <AtlStatusBadge :value="file.status" />
                    <RouterLink
                      v-if="canOpenRequest"
                      :to="{ name: 'berthing-request', params: { id: file.berthing_request_id } }"
                      class="text-fg-link hover:underline"
                    >
                      {{ t('requests.table.number', { id: file.berthing_request_id }) }}
                    </RouterLink>
                    <span v-else>{{
                      t('requests.table.number', { id: file.berthing_request_id })
                    }}</span>
                    <span v-if="file.is_manually_corrected"
                      >· {{ t('baplie.table.corrected') }}</span
                    >
                  </p>
                </td>
                <td class="px-4 py-3 align-top">
                  <p class="type-body-s text-fg">
                    <bdi>{{ file.vessel?.name ?? '—' }}</bdi>
                  </p>
                  <p v-if="file.vessel" class="type-caption whitespace-nowrap text-fg-muted">
                    {{ t('requests.table.imo', { imo: file.vessel.imo_number }) }}
                  </p>
                </td>
                <td class="px-4 py-3 align-top whitespace-nowrap">
                  <p class="type-body-s text-fg">
                    <bdi>{{ file.uploader?.name ?? '—' }}</bdi>
                  </p>
                  <p class="type-caption text-fg-muted">
                    {{
                      t('requests.table.createdAt', {
                        day: labels.day(file.uploaded_at),
                        time: labels.clock(file.uploaded_at),
                      })
                    }}
                  </p>
                </td>
                <td class="max-w-[280px] px-4 py-3 align-top">
                  <AtlStatusBadge
                    :value="file.parse_status"
                    :text="t(`baplie.parse.${file.parse_status}`)"
                  />
                  <p class="mt-1 type-caption text-fg-muted">{{ processing(file) }}</p>
                </td>
                <td class="px-4 py-3 align-top">
                  <div class="flex flex-wrap gap-2">
                    <RouterLink
                      v-if="file.status === 'ACTIVE' && router.hasRoute('vessel-cargo')"
                      :to="{ name: 'vessel-cargo', query: { request: file.berthing_request_id } }"
                      class="inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
                    >
                      <AppIcon name="package" />
                      {{ t('baplie.table.cargo') }}
                    </RouterLink>
                    <button
                      v-if="issueCount(file)"
                      type="button"
                      class="inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
                      @click="showIssues(file)"
                    >
                      <AppIcon name="alert" />
                      {{ t('baplie.table.issues', { count: issueCount(file) }) }}
                    </button>
                    <button
                      v-if="file.status !== 'WITHDRAWN'"
                      type="button"
                      class="inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
                      :aria-label="t('baplie.withdraw.row', { id: file.id })"
                      @click="askWithdraw(file)"
                    >
                      <AppIcon name="ban" />
                      {{ t('baplie.withdraw.action') }}
                    </button>
                    <span
                      v-if="!issueCount(file) && file.status === 'WITHDRAWN'"
                      class="type-caption text-fg-muted"
                      >—</span
                    >
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer class="flex items-center justify-between gap-3 border-t border-edge px-4 py-2.5">
          <p class="type-caption text-fg-muted" aria-live="polite">
            {{ t('baplie.table.shown', { from: firstRow, to: lastRow, total }) }}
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

    <AtlAlert tone="info" :title="t('baplie.rulesTitle')">{{ t('baplie.rules') }}</AtlAlert>

    <!-- Upload -->
    <AtlDialog v-model:visible="upload.open" :title="t('baplie.upload.title')">
      <form id="baplie-upload" class="flex flex-col gap-4" novalidate @submit.prevent="send">
        <div class="rounded-control border border-edge bg-subtle px-4 py-3">
          <p class="type-strong-s text-fg" dir="ltr">
            <bdi>{{ upload.file?.name }}</bdi>
          </p>
          <p class="type-caption text-fg-muted">
            {{ upload.file ? sizeLabel(upload.file.size) : '' }}
          </p>
          <p v-if="upload.fileError" class="mt-1 type-caption text-status-danger-fg" role="alert">
            {{ upload.fileError }}
          </p>
        </div>
        <AtlField
          id="baplie-upload-request"
          :label="t('baplie.upload.request')"
          :hint="t(upload.mustChoose ? 'baplie.upload.chooseHint' : 'baplie.upload.autoHint')"
          :error="upload.requestError"
        >
          <AtlSelect
            id="baplie-upload-request"
            v-model="upload.request"
            :options="requestOptions"
            :invalid="!!upload.requestError"
            :placeholder="t('baplie.upload.chooseRequest')"
          />
        </AtlField>
        <AtlAlert
          v-if="upload.error"
          tone="danger"
          live="assertive"
          :title="t('baplie.upload.rejected')"
        >
          {{ upload.error }}
        </AtlAlert>
      </form>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('baplie.upload.cancel')"
          @click="upload.open = false"
        />
        <AtlButton
          type="submit"
          form="baplie-upload"
          :loading="upload.busy"
          :disabled="!!upload.fileError"
        >
          <AppIcon name="upload" />
          {{ t(upload.request ? 'baplie.upload.linkAndSend' : 'baplie.upload.send') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- Parse issues -->
    <AtlDialog
      v-model:visible="issues.open"
      :title="issues.file ? t('baplie.issues.title', { id: issues.file.id }) : ''"
    >
      <AtlLoadingState v-if="issues.loading" :rows="3" />
      <AtlAlert v-else-if="issues.error" tone="danger">{{ issues.error }}</AtlAlert>
      <ul v-else class="flex max-h-[360px] flex-col gap-2 overflow-y-auto">
        <li
          v-for="issue in issues.items"
          :key="issue.id"
          class="rounded-control border border-edge px-3 py-2"
        >
          <p class="flex items-center gap-2">
            <AtlStatusBadge
              :value="issue.severity === 'ERROR' ? 'FAILED' : 'PENDING'"
              :text="t(`baplie.issues.${issue.severity}`)"
            />
            <code v-if="issue.segment_ref" class="type-caption text-fg-muted" dir="ltr">{{
              issue.segment_ref
            }}</code>
          </p>
          <p class="mt-1 type-body-s text-fg" dir="ltr">{{ issue.message }}</p>
        </li>
      </ul>
      <p class="type-caption text-fg-muted">{{ t('baplie.issues.note') }}</p>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('baplie.issues.close')"
          @click="issues.open = false"
        />
      </template>
    </AtlDialog>

    <!-- Withdraw -->
    <AtlDialog
      :visible="withdrawing.file != null"
      :title="withdrawing.file ? t('baplie.withdraw.title', { id: withdrawing.file.id }) : ''"
      @update:visible="(open) => !open && (withdrawing.file = null)"
    >
      <p class="type-body-s text-fg">
        {{
          t(
            withdrawing.file?.status === 'ACTIVE'
              ? 'baplie.withdraw.bodyActive'
              : 'baplie.withdraw.body',
          )
        }}
      </p>
      <AtlAlert v-if="withdrawing.error" tone="danger" live="assertive">
        {{ withdrawing.error }}
      </AtlAlert>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('baplie.withdraw.back')"
          @click="withdrawing.file = null"
        />
        <AtlButton variant="danger" :loading="withdrawing.busy" @click="confirmWithdraw">
          {{ t('baplie.withdraw.confirm') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog v-model:visible="conflict" :subject="t('baplie.subject')" @reload="reload" />
  </div>
</template>
