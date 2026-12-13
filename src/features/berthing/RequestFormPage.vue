<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlSelect from '@/components/ui/AtlSelect.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage, toApiError } from '@/api/errors'
import { useToast } from '@/composables/useToast'
import { useTerminalOptions } from '@/features/terminals/useTerminalOptions'
import { EDITABLE_STATUSES, berthingRequests } from './requests'
import {
  CONTAINER,
  OPERATIONS,
  UNITS,
  cleanImo,
  emptyCargoLine,
  imoValid,
  requestBody,
  requestErrors,
  requestForm,
  requestForms,
  storedVesselBody,
  vesselBody,
  vesselErrors,
  vesselForm,
} from './requestForm'

const i18n = useI18n()
const { t, te, locale } = i18n
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()

const editId = computed(() => (route.params.id ? Number(route.params.id) : null))
const isEdit = computed(() => editId.value != null)

// ---- Look-ups ----
const { options: terminals } = useTerminalOptions()
const { data: vesselTypes } = useQuery({
  queryKey: ['/vessel-types'],
  queryFn: requestForms.vesselTypes,
  staleTime: 5 * 60_000,
})

// ---- Edit: the request as stored ----
const existing = useQuery({
  queryKey: computed(() => ['/berthing-requests', 'detail', String(editId.value)]),
  queryFn: () => berthingRequests.get(editId.value),
  enabled: isEdit,
})
const request = computed(() => existing.data.value ?? null)
const editable = computed(() => !isEdit.value || EDITABLE_STATUSES.includes(request.value?.status))

// ---- Vessel: a stored one by IMO number, or a new one ----
const imo = ref('')
const imoError = ref('')
const looking = ref(false)
const looked = ref(null) // the IMO number last looked up
const stored = ref(null) // the stored vessel, or null when the number is new
const newVessel = reactive(vesselForm(null))
const vesselFieldErrors = ref({})

const vessel = computed(() => (isEdit.value ? request.value?.vessel : stored.value))
const isNewVessel = computed(() => !isEdit.value && looked.value && !stored.value)
const vesselTypeCode = computed(() => {
  if (vessel.value) return vessel.value.vessel_type?.code ?? null
  if (!isNewVessel.value || !newVessel.vessel_type_id) return null
  return (vesselTypes.value ?? []).find((v) => v.id === newVessel.vessel_type_id)?.code ?? null
})
const isContainer = computed(() =>
  vesselTypeCode.value == null ? null : vesselTypeCode.value === CONTAINER,
)
const maxDraft = computed(() =>
  vessel.value ? vessel.value.max_draft : isNewVessel.value ? newVessel.max_draft || null : null,
)

async function lookUp() {
  imoError.value = ''
  const value = cleanImo(imo.value)
  imo.value = value
  if (!imoValid(value)) {
    imoError.value = t('errors.vessels.imo_check_digit')
    return
  }
  looking.value = true
  try {
    stored.value = await requestForms.findVessel(value)
    looked.value = value
    if (!stored.value) Object.assign(newVessel, vesselForm(null))
    vesselFieldErrors.value = {}
  } catch (err) {
    imoError.value = errorMessage(err, i18n)
  } finally {
    looking.value = false
  }
}
function changeVessel() {
  looked.value = null
  stored.value = null
  imoError.value = ''
}
// The number changed after a look-up: look it up again before saving.
watch(imo, (value) => {
  if (looked.value && cleanImo(value) !== looked.value) changeVessel()
})

// From P-33 or a link: ?imo=9312341 looks the vessel up straight away.
if (!editId.value && route.query.imo) {
  imo.value = String(route.query.imo)
  lookUp()
}

// ---- The call ----
const form = reactive(requestForm(null))
watch(
  request,
  (r) => {
    if (r) Object.assign(form, requestForm(r))
  },
  { immediate: true },
)
const terminalOptions = computed(() =>
  terminals.value
    .filter((term) => term.is_active !== false || term.id === request.value?.requested_terminal_id)
    .map((term) => ({ value: term.id, label: `${term.code} · ${term.name}` })),
)
const cargoTypesQuery = useQuery({
  queryKey: computed(() => ['/cargo-types', form.requested_terminal_id || null]),
  queryFn: () => requestForms.cargoTypes(form.requested_terminal_id || null),
  enabled: computed(() => !!form.requested_terminal_id),
  staleTime: 5 * 60_000,
})
const cargoTypes = computed(() => cargoTypesQuery.data.value ?? [])
const cargoOptions = computed(() =>
  cargoTypes.value.map((c) => ({
    value: c.id,
    label: c.is_dangerous ? `${c.name} · IMDG ${c.imdg_class}` : c.name,
  })),
)
const operationOptions = computed(() =>
  OPERATIONS.map((o) => ({ value: o, label: t(`requestDetails.cargo.operations.${o}`) })),
)
const unitOptions = computed(() =>
  UNITS.map((u) => ({ value: u, label: t(`requestForm.cargo.units.${u}`) })),
)
function addLine() {
  form.cargo.push(emptyCargoLine())
}
function removeLine(i) {
  form.cargo.splice(i, 1)
  errors.value = {}
}

// ---- Save ----
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const readOnly = ref(false)
const conflict = ref(false)
const errorCount = computed(
  () =>
    Object.keys(errors.value).length +
    Object.keys(vesselFieldErrors.value).length +
    (imoError.value ? 1 : 0),
)
const translate = (map) => Object.fromEntries(Object.entries(map).map(([k, key]) => [k, t(key)]))

// Until every 409 names its rule in message_key (backend PR 126), the rule's key may come as the
// text of `detail`.
function refusal(problem) {
  if (problem.detail?.startsWith('errors.') && te(problem.detail)) return t(problem.detail)
  return errorMessage(problem, i18n)
}

async function save() {
  formError.value = ''
  if (!isEdit.value && !looked.value) {
    imoError.value = imoError.value || t('requestForm.vessel.lookFirst')
    errors.value = {}
    return
  }
  vesselFieldErrors.value = isNewVessel.value ? translate(vesselErrors(newVessel)) : {}
  errors.value = translate(
    requestErrors(form, { maxDraft: maxDraft.value, isContainer: isContainer.value }),
  )
  if (errorCount.value) return
  saving.value = true
  try {
    const body = requestBody(form, { isContainer: isContainer.value })
    const saved = isEdit.value
      ? await requestForms.update(editId.value, { ...body, version: request.value.version })
      : await requestForms.create({
          ...body,
          vessel: stored.value
            ? storedVesselBody(stored.value)
            : vesselBody(looked.value, newVessel),
        })
    queryClient.invalidateQueries({ queryKey: ['/berthing-requests'] })
    toast.success(t(isEdit.value ? 'requestForm.saved' : 'requestForm.created', { id: saved.id }))
    router.push({ name: 'berthing-request', params: { id: saved.id } })
  } catch (err) {
    const problem = toApiError(err)
    if (problem.code === 'VERSION_CONFLICT') conflict.value = true
    else if (problem.code === 'LICENSE_READ_ONLY') readOnly.value = true
    else if (problem.isValidation) {
      const onRequest = {}
      const onVessel = {}
      let other = ''
      for (const [path, list] of Object.entries(problem.fieldErrors ?? {})) {
        const key = list?.[0]
        const message = key && te(key) ? t(key) : t('validation.invalid')
        if (path === 'vessel.imo_number') imoError.value = message
        else if (path.startsWith('vessel.') && isNewVessel.value) onVessel[path.slice(7)] = message
        else if (path in form || path.startsWith('cargo')) onRequest[path] = message
        else other ||= message
      }
      errors.value = onRequest
      vesselFieldErrors.value = onVessel
      if (!errorCount.value) formError.value = other || errorMessage(problem, i18n)
    } else formError.value = refusal(problem)
  } finally {
    saving.value = false
  }
}

const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    await existing.refetch()
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

const back = computed(() =>
  isEdit.value
    ? { name: 'berthing-request', params: { id: editId.value } }
    : { name: 'berthing-requests' },
)
const metres = (v) =>
  v == null || v === ''
    ? t('requestForm.notProvided')
    : t('requestForm.metres', { value: new Intl.NumberFormat(locale.value).format(Number(v)) })
const summaryFacts = computed(() => {
  const v = vessel.value
  if (!v) return []
  return [
    ['name', v.name],
    ['imo', v.imo_number],
    ['type', v.vessel_type?.name ?? t('requestForm.notProvided')],
    ['loa', metres(v.loa)],
    ['beam', metres(v.beam)],
    ['maxDraft', metres(v.max_draft)],
    ['callSign', v.call_sign || t('requestForm.notProvided')],
    ['flag', v.flag_state || t('requestForm.notProvided')],
  ]
})
const sectionClass = 'flex flex-col gap-4 rounded-control border border-edge bg-card p-5'
</script>

<!-- P-35 Berthing Request Form (FE-055), Figma "P-35 / Berthing Request Form / *": create
     (/berthing/requests/new, ?imo= from P-33) and edit (/berthing/requests/:id/edit, while
     SUBMITTED or NEEDS_REVISION). The API needs the whole call (voyage, ETA, drafts, ports, block
     coefficient, tonnages, cargo), so the form asks for it; Figma shows only the vessel and the
     terminal. A stored vessel is looked up by IMO number and shown read-only. -->
<template>
  <div class="flex max-w-5xl flex-col gap-4">
    <RouterLink
      :to="back"
      class="inline-flex w-fit items-center gap-1.5 type-body-m text-fg-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      <AppIcon name="arrowleft" class="rtl:rotate-180" />
      {{ t(isEdit ? 'requestForm.backToRequest' : 'requestForm.backToList') }}
    </RouterLink>

    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>

    <template v-if="isEdit && existing.isPending.value">
      <div class="rounded-control border border-edge bg-card"><AtlLoadingState :rows="6" /></div>
    </template>
    <div
      v-else-if="isEdit && existing.isError.value"
      class="rounded-control border border-edge bg-card"
    >
      <AtlErrorState
        :title="t('requestForm.loadError')"
        :message="errorMessage(existing.error.value, i18n)"
        retryable
        @retry="existing.refetch()"
      />
    </div>

    <form v-else id="request-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
      <section
        v-if="isEdit"
        class="flex flex-wrap items-center gap-3 rounded-control border border-edge bg-subtle px-4 py-3"
      >
        <span class="type-strong-m text-fg">{{
          t('requestForm.requestId', { id: request.id })
        }}</span>
        <span class="type-body-s text-fg-muted">{{ t('requestForm.currentStatus') }}</span>
        <AtlStatusBadge :value="request.status" />
      </section>
      <AtlAlert
        v-if="isEdit"
        :tone="editable ? 'warning' : 'danger'"
        :title="t(editable ? 'requestForm.editOpen.title' : 'requestForm.editClosed.title')"
      >
        {{ t(editable ? 'requestForm.editOpen.body' : 'requestForm.editClosed.body') }}
      </AtlAlert>

      <AtlAlert
        v-if="errorCount"
        tone="info"
        live="assertive"
        :title="t('form.invalid.title', errorCount)"
      >
        {{ t('form.invalid.body') }}
      </AtlAlert>
      <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>

      <fieldset :disabled="!editable || readOnly" class="flex flex-col gap-4">
        <!-- Vessel -->
        <section :class="sectionClass" data-section="vessel">
          <div>
            <h2 class="type-h3 text-fg">{{ t('requestForm.vessel.title') }}</h2>
            <p class="type-body-s text-fg-muted">
              {{ t(isEdit ? 'requestForm.vessel.fixed' : 'requestForm.vessel.intro') }}
            </p>
          </div>

          <div v-if="!isEdit" class="flex flex-wrap items-start gap-3">
            <div class="w-64">
              <AtlInput
                id="vessel-imo"
                v-model="imo"
                dir="ltr"
                inputmode="numeric"
                autocomplete="off"
                :label="t('requestForm.vessel.imo')"
                :hint="imoError ? '' : t('requestForm.vessel.imoHint')"
                :error="imoError"
                @keydown.enter.prevent="lookUp"
              />
            </div>
            <div class="pt-7">
              <AtlButton variant="secondary" :loading="looking" @click="lookUp">
                <AppIcon name="search" />
                {{ t('requestForm.vessel.find') }}
              </AtlButton>
            </div>
          </div>

          <div
            v-if="vessel"
            class="flex flex-col gap-3 rounded-control border border-edge bg-subtle p-4"
            data-vessel-summary
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="type-strong-m text-fg">{{ t('requestForm.vessel.stored') }}</h3>
              <button
                v-if="!isEdit"
                type="button"
                class="type-body-s text-fg-link hover:underline"
                @click="changeVessel"
              >
                {{ t('requestForm.vessel.change') }}
              </button>
            </div>
            <dl class="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              <div v-for="[key, value] in summaryFacts" :key="key">
                <dt class="type-body-s text-fg-muted">
                  {{ t(`requestForm.vessel.facts.${key}`) }}
                </dt>
                <dd class="type-strong-s text-fg">
                  <bdi>{{ value }}</bdi>
                </dd>
              </div>
            </dl>
            <p class="type-body-s text-fg-muted">{{ t('requestForm.vessel.storedNote') }}</p>
          </div>

          <template v-if="isNewVessel">
            <AtlAlert tone="info" :title="t('requestForm.vessel.new.title', { imo: looked })">
              {{ t('requestForm.vessel.new.body') }}
            </AtlAlert>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <AtlInput
                id="vessel-name"
                v-model="newVessel.name"
                :label="t('requestForm.vessel.facts.name')"
                :error="vesselFieldErrors.name"
              />
              <AtlField
                id="vessel-type"
                :label="t('requestForm.vessel.facts.type')"
                :error="vesselFieldErrors.vessel_type_id"
              >
                <AtlSelect
                  id="vessel-type"
                  v-model="newVessel.vessel_type_id"
                  :options="(vesselTypes ?? []).map((v) => ({ value: v.id, label: v.name }))"
                  :placeholder="t('requestForm.vessel.typePlaceholder')"
                  :invalid="!!vesselFieldErrors.vessel_type_id"
                />
              </AtlField>
              <AtlInput
                id="vessel-call-sign"
                v-model="newVessel.call_sign"
                dir="ltr"
                :label="t('requestForm.vessel.facts.callSign')"
                :error="vesselFieldErrors.call_sign"
              />
              <AtlInput
                v-for="field in ['loa', 'beam', 'max_draft']"
                :id="`vessel-${field}`"
                :key="field"
                v-model="newVessel[field]"
                inputmode="decimal"
                dir="ltr"
                :label="t(`requestForm.vessel.fields.${field}`)"
                :error="vesselFieldErrors[field]"
              />
              <AtlInput
                id="vessel-net-tonnage"
                v-model="newVessel.net_tonnage"
                inputmode="numeric"
                dir="ltr"
                :label="t('requestForm.vessel.fields.net_tonnage')"
                :hint="t('requestForm.optionalForApproval')"
                :error="vesselFieldErrors.net_tonnage"
              />
              <AtlInput
                id="vessel-moulded-depth"
                v-model="newVessel.moulded_depth"
                inputmode="decimal"
                dir="ltr"
                :label="t('requestForm.vessel.fields.moulded_depth')"
                :hint="t('requestForm.optionalForApproval')"
                :error="vesselFieldErrors.moulded_depth"
              />
              <AtlInput
                id="vessel-flag"
                v-model="newVessel.flag_state"
                dir="ltr"
                maxlength="2"
                :label="t('requestForm.vessel.facts.flag')"
                :hint="t('requestForm.vessel.flagHint')"
                :error="vesselFieldErrors.flag_state"
              />
            </div>
          </template>
        </section>

        <!-- The call -->
        <section :class="sectionClass" data-section="call">
          <h2 class="type-h3 text-fg">{{ t('requestForm.call.title') }}</h2>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <AtlField
              id="request-terminal"
              :label="t('requestForm.call.terminal')"
              :error="errors.requested_terminal_id"
            >
              <AtlSelect
                id="request-terminal"
                v-model="form.requested_terminal_id"
                :options="terminalOptions"
                :placeholder="t('requestForm.call.terminalPlaceholder')"
                :invalid="!!errors.requested_terminal_id"
              />
            </AtlField>
            <AtlInput
              id="request-voyage"
              v-model="form.carrier_voyage_number"
              dir="ltr"
              maxlength="17"
              :label="t('requestForm.call.voyage')"
              :hint="t('requestForm.call.voyageHint')"
              :error="errors.carrier_voyage_number"
            />
            <AtlInput
              id="request-eta"
              v-model="form.requested_eta"
              type="datetime-local"
              :label="t('requestForm.call.eta')"
              :error="errors.requested_eta"
            />
            <AtlInput
              id="request-arrival-draft"
              v-model="form.arrival_draft"
              inputmode="decimal"
              dir="ltr"
              :label="t('requestForm.call.arrivalDraft')"
              :hint="maxDraft ? t('requestForm.call.maxDraft', { value: maxDraft }) : ''"
              :error="errors.arrival_draft"
            />
            <AtlInput
              id="request-departure-draft"
              v-model="form.departure_draft"
              inputmode="decimal"
              dir="ltr"
              :label="t('requestForm.call.departureDraft')"
              :hint="t('requestForm.optional')"
              :error="errors.departure_draft"
            />
            <AtlInput
              id="request-trip"
              v-model="form.egmsw_trip_number"
              dir="ltr"
              :label="t('requestForm.call.trip')"
              :hint="t('requestForm.optional')"
              :error="errors.egmsw_trip_number"
            />
            <AtlInput
              id="request-previous-port"
              v-model="form.previous_port"
              dir="ltr"
              maxlength="5"
              :label="t('requestForm.call.previousPort')"
              :hint="t('requestForm.call.locodeHint')"
              :error="errors.previous_port"
            />
            <AtlInput
              id="request-next-port"
              v-model="form.next_port"
              dir="ltr"
              maxlength="5"
              :label="t('requestForm.call.nextPort')"
              :hint="t('requestForm.call.locodeHint')"
              :error="errors.next_port"
            />
          </div>
        </section>

        <!-- Figures for this call -->
        <section :class="sectionClass" data-section="figures">
          <h2 class="type-h3 text-fg">{{ t('requestForm.figures.title') }}</h2>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <AtlInput
              id="request-block-coefficient"
              v-model="form.block_coefficient"
              inputmode="decimal"
              dir="ltr"
              :label="t('requestForm.figures.blockCoefficient')"
              :hint="t('requestForm.figures.blockCoefficientHint')"
              :error="errors.block_coefficient"
            />
            <AtlInput
              id="request-gross-tonnage"
              v-model="form.gross_tonnage"
              inputmode="numeric"
              dir="ltr"
              :label="t('requestForm.figures.grossTonnage')"
              :error="errors.gross_tonnage"
            />
            <AtlInput
              id="request-deadweight"
              v-model="form.deadweight_tonnes"
              inputmode="numeric"
              dir="ltr"
              :label="t('requestForm.figures.deadweight')"
              :error="errors.deadweight_tonnes"
            />
            <AtlInput
              v-if="isContainer"
              id="request-container-count"
              v-model="form.loading_container_count"
              inputmode="numeric"
              dir="ltr"
              :label="t('requestForm.figures.containerCount')"
              :hint="t('requestForm.optional')"
              :error="errors.loading_container_count"
            />
          </div>
        </section>

        <!-- Cargo -->
        <section :class="sectionClass" data-section="cargo">
          <div>
            <h2 class="type-h3 text-fg">{{ t('requestForm.cargo.title') }}</h2>
            <p class="type-body-s text-fg-muted">
              {{
                isContainer === false
                  ? t('requestForm.cargo.required')
                  : isContainer
                    ? t('requestForm.cargo.optional')
                    : t('requestForm.cargo.pickVessel')
              }}
            </p>
          </div>
          <AtlAlert v-if="errors.cargo" tone="danger">{{ errors.cargo }}</AtlAlert>
          <p v-if="!form.requested_terminal_id" class="type-body-s text-fg-muted">
            {{ t('requestForm.cargo.pickTerminal') }}
          </p>
          <div
            v-for="(line, i) in form.cargo"
            :key="i"
            class="grid grid-cols-1 items-start gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]"
            :data-cargo-line="i"
          >
            <AtlField
              :id="`cargo-type-${i}`"
              :label="t('requestForm.cargo.type')"
              :error="errors[`cargo.${i}.cargo_type_id`]"
            >
              <AtlSelect
                :id="`cargo-type-${i}`"
                v-model="line.cargo_type_id"
                :options="cargoOptions"
                :placeholder="t('requestForm.cargo.typePlaceholder')"
                :invalid="!!errors[`cargo.${i}.cargo_type_id`]"
              />
            </AtlField>
            <AtlField :id="`cargo-operation-${i}`" :label="t('requestForm.cargo.operation')">
              <AtlSelect
                :id="`cargo-operation-${i}`"
                v-model="line.operation"
                :options="operationOptions"
              />
            </AtlField>
            <AtlInput
              :id="`cargo-quantity-${i}`"
              v-model="line.quantity"
              inputmode="decimal"
              dir="ltr"
              :label="t('requestForm.cargo.quantity')"
              :error="errors[`cargo.${i}.quantity`]"
            />
            <AtlField :id="`cargo-unit-${i}`" :label="t('requestForm.cargo.unit')">
              <AtlSelect
                :id="`cargo-unit-${i}`"
                v-model="line.quantity_unit"
                :options="unitOptions"
              />
            </AtlField>
            <button
              type="button"
              class="mt-7 inline-flex size-10 items-center justify-center rounded-control border border-edge-strong bg-card text-fg hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
              :aria-label="t('requestForm.cargo.remove', { n: i + 1 })"
              @click="removeLine(i)"
            >
              <AppIcon name="trash" />
            </button>
          </div>
          <div>
            <AtlButton variant="secondary" :disabled="!form.requested_terminal_id" @click="addLine">
              <AppIcon name="plus" />
              {{ t('requestForm.cargo.add') }}
            </AtlButton>
          </div>
        </section>
      </fieldset>

      <div class="flex flex-wrap justify-end gap-2">
        <AtlButton
          variant="secondary"
          :label="t('pilots.form.cancel')"
          @click="router.push(back)"
        />
        <AtlButton type="submit" :loading="saving" :disabled="!editable || readOnly">
          <AppIcon name="save" />
          {{ t(isEdit ? 'requestForm.save' : 'requestForm.submit') }}
        </AtlButton>
      </div>
    </form>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('requestForm.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
