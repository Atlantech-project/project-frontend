<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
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
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { useLiveEvent } from '@/app/liveUpdates'
import { useToast } from '@/composables/useToast'
import { resourceKeys, useResourceList } from '@/composables/useResource'
import { useSessionStore } from '@/stores/session'
import { baplieFiles } from './baplie'
import {
  FULL_EMPTY_FILTERS,
  PAGE_SIZE,
  containersOf,
  isIncomplete,
  missingParticulars,
  particularsChanges,
  particularsErrors,
  particularsForm,
  stowageOf,
  VESSELS,
  getVessel,
  saveVessel,
} from './manifest'
import { berthingRequests } from './requests'

const i18n = useI18n()
const { t } = i18n
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const toast = useToast()
const queryClient = useQueryClient()
const canEdit = computed(() => session.role === 'PORT_STAFF')

// ---- Which request ----
// The manifest belongs to a request's ACTIVE BAPLIE file, so the page shows one request at a
// time: ?request=<id> from P-31 or P-36, else the newest request.
const { items: requests, isPending: requestsPending } = useResourceList(berthingRequests, {
  page: 1,
  per_page: 100,
})
const requestId = computed(() => {
  const asked = String(route.query.request ?? '')
  if (/^\d+$/.test(asked)) return asked
  return requests.value[0] ? String(requests.value[0].id) : ''
})
const requestOptions = computed(() =>
  requests.value.map((r) => ({
    value: String(r.id),
    label: t('vesselCargo.requestOption', {
      id: r.id,
      vessel: r.vessel?.name ?? '',
      voyage: r.carrier_voyage_number ?? '—',
    }),
  })),
)
function chooseRequest(id) {
  router.replace({ query: { ...route.query, request: id } })
}
const request = computed(() => requests.value.find((r) => String(r.id) === requestId.value))

// ---- Vessel ----
const vesselId = computed(() => request.value?.vessel?.id ?? request.value?.vessel_id)
const vesselKeys = resourceKeys(VESSELS)
const {
  data: vessel,
  isPending: vesselPending,
  isError: vesselFailed,
  error: vesselError,
  refetch: refetchVessel,
} = useQuery({
  queryKey: computed(() => vesselKeys.detail(vesselId.value)),
  queryFn: () => getVessel(vesselId.value),
  enabled: computed(() => vesselId.value != null),
})
const missing = computed(() => missingParticulars(vessel.value))

// ---- Active BAPLIE file ----
const { data: activeFile } = useQuery({
  queryKey: computed(() => [baplieFiles.path, 'list', { active: requestId.value }]),
  queryFn: async () =>
    (await baplieFiles.list({ berthing_request_id: requestId.value, status: 'ACTIVE' })).items[0] ??
    null,
  enabled: computed(() => !!requestId.value),
})

// ---- Manifest ----
const filters = reactive({ q: '', fullEmpty: '' })
const search = ref('')
let searchTimer
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (filters.q = value), 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))
const page = ref(1)
watch([filters, requestId], () => (page.value = 1))
const filtered = computed(() => !!(filters.q.trim() || filters.fullEmpty))
function clearFilters() {
  search.value = ''
  Object.assign(filters, { q: '', fullEmpty: '' })
}

const containersKey = (extra) => ['/berthing-requests', 'containers', requestId.value, extra]
const manifest = useQuery({
  queryKey: computed(() => containersKey({ ...filters, page: page.value })),
  queryFn: () => containersOf(requestId.value, { ...filters, page: page.value }),
  enabled: computed(() => !!requestId.value),
  placeholderData: keepPreviousData,
})
const lines = computed(() => manifest.data.value?.items ?? [])
const total = computed(() => manifest.data.value?.total ?? 0)
const lastPage = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const firstRow = computed(() => (page.value - 1) * PAGE_SIZE + 1)
const lastRow = computed(() => firstRow.value + lines.value.length - 1)

// The summary: all lines and the incomplete ones (one row each is enough for the counts).
const summary = useQuery({
  queryKey: computed(() => containersKey('summary')),
  queryFn: async () => {
    const [all, incomplete] = await Promise.all([
      containersOf(requestId.value, {}),
      containersOf(requestId.value, { fullEmpty: 'MISSING' }),
    ])
    return { total: all.total, incomplete: incomplete.total }
  },
  enabled: computed(() => !!requestId.value),
})

// A new parse changes the active file and its lines.
useLiveEvent('BAPLIE_PARSED', (data) => {
  if (String(data?.id) === requestId.value || data?.entity === 'baplie_file')
    queryClient.invalidateQueries({ queryKey: ['/berthing-requests', 'containers'] })
})

const fullEmptyOptions = computed(() =>
  FULL_EMPTY_FILTERS.map((value) => ({
    value,
    label: t(`vesselCargo.fullEmpty.${value || 'all'}`),
  })),
)

const number = (value) => (value == null ? null : String(Number(value)).replace(/\.0+$/, ''))
const vesselFacts = computed(() => {
  const v = vessel.value ?? {}
  const metres = (value) =>
    value == null ? null : t('requestDetails.units.metres', { value: number(value) })
  return [
    ['vesselName', v.name],
    ['imo', v.imo_number],
    ['callSign', v.call_sign],
    ['vesselType', v.vessel_type?.name],
    ['loa', metres(v.loa)],
    ['beam', metres(v.beam)],
    ['maxDraft', metres(v.max_draft)],
    [
      'netTonnage',
      v.net_tonnage == null
        ? null
        : t('requestDetails.units.tonnes', { value: number(v.net_tonnage) }),
    ],
    ['mouldedDepth', metres(v.moulded_depth)],
    ['flag', v.flag_state],
  ]
})
const sizeOf = (type) =>
  type
    ? t('vesselCargo.size', {
        length: type.length_ft,
        kind: t(
          type.is_high_cube ? 'vesselCargo.highCube' : `vesselCargo.groups.${type.type_group}`,
        ),
        code: type.code,
      })
    : null
const weightOf = (kg) =>
  kg == null ? null : t('vesselCargo.kg', { value: kg.toLocaleString('en-US') })

// ---- Edit particulars ----
const editing = ref(false)
const form = reactive({})
const formErrors = ref({})
const saving = ref(false)
const saveError = ref('')
const conflict = ref(false)
const FIELDS = [
  ['name', 'vesselName'],
  ['call_sign', 'callSign'],
  ['flag_state', 'flag'],
  ['loa', 'loa'],
  ['beam', 'beam'],
  ['max_draft', 'maxDraft'],
  ['net_tonnage', 'netTonnage'],
  ['moulded_depth', 'mouldedDepth'],
]
function startEdit() {
  Object.assign(form, particularsForm(vessel.value))
  formErrors.value = {}
  saveError.value = ''
  editing.value = true
}
async function save() {
  const local = particularsErrors(form)
  formErrors.value = Object.fromEntries(
    Object.entries(local).map(([field, rule]) => [field, t(`vesselCargo.edit.rules.${rule}`)]),
  )
  if (Object.keys(local).length) return
  const changes = particularsChanges(vessel.value, form)
  if (!Object.keys(changes).length) {
    editing.value = false
    return
  }
  saving.value = true
  saveError.value = ''
  try {
    const data = await saveVessel(vessel.value.id, {
      ...changes,
      version: vessel.value.version,
    })
    queryClient.setQueryData(vesselKeys.detail(vesselId.value), data)
    queryClient.invalidateQueries({ queryKey: resourceKeys(berthingRequests.path).all })
    editing.value = false
    toast.success(t('vesselCargo.edit.done', { name: data.name }))
  } catch (err) {
    const problem = toApiError(err)
    if (problem.code === 'VERSION_CONFLICT') {
      editing.value = false
      conflict.value = true
    } else if (problem.isValidation) formErrors.value = fieldMessages(problem, i18n)
    else saveError.value = errorMessage(problem, i18n)
  } finally {
    saving.value = false
  }
}
async function reload() {
  await refetchVessel()
  conflict.value = false
}

const columns = ['container', 'size', 'fullEmpty', 'weight', 'hazard', 'stowage', 'pol', 'pod']
</script>

<!-- P-33 Vessel & Cargo Data (FE-053), Figma "P-33 / Vessel & Cargo Data / *": one request's
     vessel particulars (editable by Port Authority Staff: net tonnage and moulded depth are needed
     before preliminary approval) and the container manifest of its ACTIVE BAPLIE file, read-only.
     Missing values are shown as "Not provided", never guessed; incomplete lines block customs
     approval (P3-H8). The API filters the manifest by container number and full/empty only. -->
<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="w-full max-w-[420px]">
        <AtlField id="vessel-request" :label="t('vesselCargo.request')">
          <AtlSelect
            id="vessel-request"
            :model-value="requestId"
            :options="requestOptions"
            :placeholder="t('vesselCargo.chooseRequest')"
            searchable
            @update:model-value="chooseRequest"
          />
        </AtlField>
      </div>
      <div v-if="request" class="flex flex-wrap gap-2">
        <AtlButton v-if="canEdit && vessel" variant="secondary" @click="startEdit">
          <AppIcon name="pencil" />
          {{ t('vesselCargo.edit.open') }}
        </AtlButton>
        <AtlButton
          v-if="router.hasRoute('berthing-request')"
          variant="secondary"
          @click="router.push({ name: 'berthing-request', params: { id: request.id } })"
        >
          <AppIcon name="eye" />
          {{ t('vesselCargo.openRequest') }}
        </AtlButton>
      </div>
    </div>

    <AtlLoadingState v-if="requestsPending" :rows="4" />
    <AtlEmptyState
      v-else-if="!request"
      :title="t('vesselCargo.noRequest.title')"
      :message="t('vesselCargo.noRequest.body')"
    />

    <template v-else>
      <p class="type-body-s text-fg-muted">
        <template v-if="activeFile">
          {{ t('vesselCargo.source', { id: activeFile.id }) }}
          <RouterLink
            v-if="router.hasRoute('baplie-files')"
            :to="{ name: 'baplie-files', query: { request: request.id } }"
            class="ms-1 text-fg-link hover:underline"
            >{{ t('vesselCargo.sourceLink') }}</RouterLink
          >
        </template>
        <template v-else>{{ t('vesselCargo.noSource') }}</template>
      </p>

      <AtlAlert v-if="missing.length" tone="warning" :title="t('vesselCargo.incomplete.title')">
        {{
          t('vesselCargo.incomplete.body', {
            fields: missing
              .map((f) =>
                t(`vesselCargo.fields.${f === 'net_tonnage' ? 'netTonnage' : 'mouldedDepth'}`),
              )
              .join(' · '),
          })
        }}
      </AtlAlert>

      <!-- Vessel summary -->
      <section class="rounded-control border border-edge bg-subtle p-5">
        <h2 class="type-h3 text-fg">{{ t('vesselCargo.vesselTitle') }}</h2>
        <AtlLoadingState v-if="vesselPending" :rows="2" />
        <AtlErrorState
          v-else-if="vesselFailed"
          :title="t('vesselCargo.vesselError')"
          :message="errorMessage(vesselError, i18n)"
          retryable
          @retry="refetchVessel()"
        />
        <dl v-else class="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
          <div v-for="[key, value] in vesselFacts" :key="key">
            <dt class="type-caption text-fg-muted">{{ t(`vesselCargo.fields.${key}`) }}</dt>
            <dd class="type-body-m" :class="value ? 'text-fg' : 'text-status-warning-fg'">
              <bdi>{{ value || t('vesselCargo.notProvided') }}</bdi>
            </dd>
          </div>
        </dl>
      </section>

      <!-- Container summary -->
      <section
        class="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-control border border-edge bg-subtle px-5 py-3"
      >
        <h2 class="type-strong-m text-fg">{{ t('vesselCargo.summary.title') }}</h2>
        <template v-if="summary.data.value">
          <p class="type-body-s text-fg">
            {{
              t(
                'vesselCargo.summary.total',
                { count: summary.data.value.total },
                summary.data.value.total,
              )
            }}
          </p>
          <p
            class="type-body-s"
            :class="summary.data.value.incomplete ? 'text-status-warning-fg' : 'text-fg-muted'"
          >
            {{
              t(
                'vesselCargo.summary.incomplete',
                { count: summary.data.value.incomplete },
                summary.data.value.incomplete,
              )
            }}
          </p>
          <AtlButton
            v-if="summary.data.value.incomplete"
            variant="ghost"
            size="sm"
            :label="t('vesselCargo.summary.showIncomplete')"
            @click="filters.fullEmpty = 'MISSING'"
          />
        </template>
        <p v-else class="type-body-s text-fg-muted">—</p>
      </section>

      <form
        class="flex flex-wrap items-start gap-3 rounded-control border border-edge bg-subtle p-3"
        role="search"
        @submit.prevent
      >
        <div class="min-w-[200px] flex-1">
          <AtlInput
            id="manifest-search"
            v-model="search"
            type="search"
            dir="ltr"
            :label="t('vesselCargo.filters.search')"
            :placeholder="t('vesselCargo.filters.searchPlaceholder')"
            autocomplete="off"
          />
        </div>
        <div class="min-w-[200px] flex-1">
          <AtlField id="manifest-full-empty" :label="t('vesselCargo.filters.fullEmpty')">
            <AtlSelect
              id="manifest-full-empty"
              v-model="filters.fullEmpty"
              :options="fullEmptyOptions"
            />
          </AtlField>
        </div>
        <div class="self-end pb-0.5">
          <AtlButton
            variant="secondary"
            :label="t('vesselCargo.filters.clear')"
            :disabled="!filtered"
            @click="clearFilters"
          />
        </div>
      </form>

      <section class="overflow-hidden rounded-control border border-edge bg-card">
        <header class="flex h-12 items-center justify-between gap-3 px-4">
          <h2 class="type-h3 text-fg">{{ t('vesselCargo.manifest.title') }}</h2>
          <p class="type-caption text-fg-muted">{{ t('vesselCargo.manifest.readOnly') }}</p>
        </header>
        <div v-if="manifest.isPending.value" class="border-t border-edge">
          <AtlLoadingState :rows="6" />
        </div>
        <div v-else-if="manifest.isError.value" class="border-t border-edge">
          <AtlErrorState
            :title="t('vesselCargo.manifest.error')"
            :message="errorMessage(manifest.error.value, i18n)"
            retryable
            @retry="manifest.refetch()"
          />
        </div>
        <div v-else-if="!lines.length" class="border-t border-edge">
          <AtlEmptyState
            :title="
              t(filtered ? 'vesselCargo.manifest.filteredTitle' : 'vesselCargo.manifest.emptyTitle')
            "
            :message="
              t(filtered ? 'vesselCargo.manifest.filteredBody' : 'vesselCargo.manifest.emptyBody')
            "
          >
            <AtlButton
              v-if="filtered"
              variant="secondary"
              :label="t('vesselCargo.filters.clear')"
              @click="clearFilters"
            />
          </AtlEmptyState>
        </div>
        <template v-else>
          <div class="overflow-x-auto" :class="{ 'opacity-60': manifest.isFetching.value }">
            <table class="w-full min-w-[960px] text-start">
              <thead class="border-y border-edge bg-subtle">
                <tr class="h-11">
                  <th
                    v-for="column in columns"
                    :key="column"
                    scope="col"
                    class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
                  >
                    {{ t(`vesselCargo.manifest.columns.${column}`) }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="line in lines"
                  :key="line.id"
                  class="h-11 border-b border-edge last:border-0"
                  :class="{ 'bg-status-warning-bg/40': isIncomplete(line) }"
                  :data-container="line.container_number"
                >
                  <td class="px-4 py-2 type-strong-s text-fg" dir="ltr">
                    {{ line.container_number }}
                    <span v-if="line.oog" class="ms-1 type-caption text-fg-muted">OOG</span>
                  </td>
                  <td class="px-4 py-2 type-body-s whitespace-nowrap text-fg">
                    {{ sizeOf(line.size_type) ?? t('vesselCargo.notProvided') }}
                    <span
                      v-if="line.reefer_set_temperature != null"
                      class="block type-caption text-fg-muted"
                      dir="ltr"
                      >{{ line.reefer_set_temperature }} °C</span
                    >
                  </td>
                  <td
                    class="px-4 py-2 type-body-s"
                    :class="line.full_empty ? 'text-fg' : 'text-status-warning-fg'"
                  >
                    {{
                      line.full_empty
                        ? t(`vesselCargo.fullEmpty.${line.full_empty}`)
                        : t('vesselCargo.notProvided')
                    }}
                  </td>
                  <td class="px-4 py-2 type-body-s whitespace-nowrap text-fg">
                    {{ weightOf(line.weight_kg) ?? '—' }}
                  </td>
                  <td class="px-4 py-2 type-body-s text-fg">
                    {{ line.imdg_class ?? t('vesselCargo.none') }}
                  </td>
                  <td class="px-4 py-2 type-body-s whitespace-nowrap text-fg" dir="ltr">
                    {{ stowageOf(line.stowage) }}
                  </td>
                  <td class="px-4 py-2 type-body-s text-fg" dir="ltr">
                    {{ line.port_of_load ?? '—' }}
                  </td>
                  <td
                    class="px-4 py-2 type-body-s"
                    :class="line.port_of_discharge ? 'text-fg' : 'text-status-warning-fg'"
                  >
                    <bdi>{{ line.port_of_discharge ?? t('vesselCargo.notProvided') }}</bdi>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <footer class="flex items-center justify-between gap-3 border-t border-edge px-4 py-2.5">
            <p class="type-caption text-fg-muted" aria-live="polite">
              {{ t('vesselCargo.manifest.shown', { from: firstRow, to: lastRow, total }) }}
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
    </template>

    <!-- Edit particulars -->
    <AtlDialog
      v-model:visible="editing"
      :title="t('vesselCargo.edit.title', { name: vessel?.name ?? '' })"
    >
      <form
        id="particulars-form"
        class="grid gap-3 sm:grid-cols-2"
        novalidate
        @submit.prevent="save"
      >
        <AtlInput
          v-for="[field, label] in FIELDS"
          :id="`particular-${field}`"
          :key="field"
          v-model="form[field]"
          :label="t(`vesselCargo.fields.${label}`)"
          :error="formErrors[field] ?? ''"
          :inputmode="['name', 'call_sign', 'flag_state'].includes(field) ? undefined : 'decimal'"
          dir="auto"
          autocomplete="off"
        />
      </form>
      <p class="type-caption text-fg-muted">{{ t('vesselCargo.edit.fixed') }}</p>
      <AtlAlert v-if="saveError" tone="danger" live="assertive">{{ saveError }}</AtlAlert>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('vesselCargo.edit.cancel')"
          @click="editing = false"
        />
        <AtlButton type="submit" form="particulars-form" :loading="saving">
          <AppIcon name="save" />
          {{ t('vesselCargo.edit.save') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('vesselCargo.edit.subject')"
      @reload="reload"
    />
  </div>
</template>
