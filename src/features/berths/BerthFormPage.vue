<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useToast } from '@/composables/useToast'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { resourceKeys, useResourceItem } from '@/composables/useResource'
import BerthStatusDialog from './BerthStatusDialog.vue'
import { useBerthStatus } from './useBerthStatus'
import {
  STATUS_ACTIONS,
  berthErrors,
  berthForm,
  berths,
  createBody,
  listTerminals,
  updateBody,
} from './berths'

const i18n = useI18n()
const { t } = i18n
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const keys = resourceKeys(berths.path)

const isNew = computed(() => route.name === 'berth-new')
const berthId = computed(() => (isNew.value ? null : route.params.id))
const {
  data: berth,
  isPending,
  isError,
  error: loadError,
  refetch,
} = useResourceItem(berths, berthId)

const { data: terminalOptions, isPending: terminalsPending } = useQuery({
  queryKey: ['berths', 'terminal-options'],
  queryFn: listTerminals,
})
// Every terminal a berth can pick: the active ones, plus any inactive one it already uses
// (an existing link stays valid; a new one must be to an active terminal).
const choices = computed(() => {
  const linked = new Set((berth.value?.terminals ?? []).map((t) => t.id))
  const options = terminalOptions.value ?? []
  const known = new Set(options.map((o) => o.id))
  const missing = (berth.value?.terminals ?? []).filter((t) => !known.has(t.id))
  return [...options, ...missing].map((o) => ({
    ...o,
    selectable: o.is_active || linked.has(o.id),
  }))
})

const form = reactive(berthForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const readOnly = ref(false)

function fill(record) {
  Object.assign(form, berthForm(record))
  errors.value = {}
  formError.value = ''
}
watch(
  () => berth.value?.version,
  () => fill(berth.value),
  { immediate: true },
)

const dirty = computed(
  () => isNew.value || JSON.stringify(form) !== JSON.stringify(berthForm(berth.value)),
)
const errorCount = computed(() => Object.keys(errors.value).length)

function toggleTerminal(id, on) {
  const ids = new Set(form.terminal_ids)
  if (on) ids.add(id)
  else ids.delete(id)
  form.terminal_ids = [...ids].sort((a, b) => a - b)
}

function showError(err) {
  const error = toApiError(err)
  if (error.isConflict) conflict.value = true
  else if (error.code === 'LICENSE_READ_ONLY') readOnly.value = true
  else if (error.isValidation) {
    errors.value = fieldMessages(error, i18n)
    if (!errorCount.value) formError.value = errorMessage(error, i18n)
  } else formError.value = errorMessage(error, i18n)
}

function keep(record) {
  queryClient.setQueryData(keys.detail(record.id), record)
  queryClient.invalidateQueries({ queryKey: keys.lists })
}

async function save() {
  formError.value = ''
  const found = berthErrors(form, { isNew: isNew.value })
  errors.value = Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
  if (errorCount.value) return
  saving.value = true
  try {
    const record = isNew.value
      ? await berths.create(createBody(form))
      : await berths.update(berth.value.id, updateBody(form, berth.value.version))
    keep(record)
    toast.success(t('berths.saved', { code: record.code }))
    router.push({ name: 'berths' })
  } catch (err) {
    showError(err)
  } finally {
    saving.value = false
  }
}

// Activate, maintenance and deactivate. They are offered once the edits are saved, because a
// status change gives the berth a new version and reloads the form.
const status = useBerthStatus({
  onSaved: keep,
  onError(err) {
    status.dialog.value = false
    showError(err)
    return ''
  },
})

// 409: someone else saved first. Reload shows the latest berth.
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    const latest = await queryClient.fetchQuery({
      queryKey: keys.detail(berthId.value),
      queryFn: () => berths.get(berthId.value),
      staleTime: 0,
    })
    fill(latest)
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

const numberInputs = [
  ['length', 'length'],
  ['water_depth', 'waterDepth'],
  ['max_vessel_loa', 'maxLoa'],
]
</script>

<!-- P-28 Berth Management, create and edit (FE-049), Figma "P-28 / Berth Management / Create
     Berth" and "Edit warning": the code is set once (the API refuses it later); the terminals
     (one or more), measurements, depth datum and location can change. Status changes through
     Activate, Maintenance and Deactivate, never through the form. -->
<template>
  <div class="flex flex-col gap-3">
    <nav class="flex flex-col gap-2" :aria-label="t('berths.form.breadcrumb')">
      <p class="type-body-m text-fg">
        {{ t('berths.title') }} /
        {{ isNew ? t('berths.form.newTitle') : (berth?.code ?? '') }}
      </p>
      <RouterLink
        :to="{ name: 'berths' }"
        class="inline-flex w-fit items-center gap-1.5 type-body-m text-fg-link hover:underline"
      >
        <AppIcon name="arrowleft" class="rtl:rotate-180" />
        {{ t('berths.form.back') }}
      </RouterLink>
    </nav>

    <AtlLoadingState v-if="!isNew && isPending" />
    <AtlErrorState
      v-else-if="!isNew && isError"
      :title="t('berths.form.loadError')"
      :message="errorMessage(loadError, i18n)"
      retryable
      @retry="refetch()"
    />

    <form v-else class="flex flex-col gap-3" novalidate @submit.prevent="save">
      <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
        {{ t('form.readOnly.body') }}
      </AtlAlert>
      <AtlAlert
        v-else-if="errorCount"
        tone="info"
        live="assertive"
        :title="t('form.invalid.title', errorCount)"
      >
        {{ t('form.invalid.body') }}
      </AtlAlert>
      <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
      <AtlAlert v-if="!isNew" tone="warning" :title="t('berths.form.plansTitle')">
        {{ t('berths.form.plansBody') }}
      </AtlAlert>

      <section class="flex flex-col gap-4 rounded-control border border-edge bg-subtle p-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="type-strong-m text-fg">
            {{ isNew ? t('berths.form.newTitle') : t('berths.form.editTitle') }}
          </h2>
          <div v-if="!isNew" class="flex flex-wrap items-center gap-3">
            <AtlStatusBadge :value="berth.status" />
            <AtlButton
              v-for="action in STATUS_ACTIONS[berth.status] ?? []"
              :key="action"
              size="sm"
              variant="secondary"
              :loading="status.working.value != null && status.target.value?.action === action"
              :disabled="readOnly || dirty"
              @click="status.ask(berth, action)"
            >
              <AppIcon
                :name="{ activate: 'check', maintenance: 'wrench', deactivate: 'ban' }[action]"
              />
              {{ t(`berths.actions.${action}`) }}
            </AtlButton>
          </div>
        </div>
        <p v-if="!isNew && dirty && !readOnly" class="type-caption text-fg-muted">
          {{ t('berths.form.saveFirst') }}
        </p>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
          <AtlInput
            id="berth-code"
            v-model="form.code"
            :label="t('berths.form.code')"
            :hint="isNew ? t('berths.form.codeHint') : t('berths.form.fixed')"
            :error="errors.code"
            :disabled="!isNew || readOnly"
            class="font-mono"
            maxlength="30"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
          />
          <AtlInput
            id="berth-name"
            v-model="form.name"
            :label="t('berths.form.name')"
            :hint="t('berths.form.optional')"
            :error="errors.name"
            :disabled="readOnly"
            maxlength="80"
            autocomplete="off"
          />
        </div>

        <fieldset
          class="flex flex-col gap-2"
          :aria-describedby="errors.terminal_ids ? 'berth-terminals-error' : 'berth-terminals-hint'"
        >
          <legend class="mb-2 type-strong-s text-fg">{{ t('berths.form.terminals') }}</legend>
          <p v-if="terminalsPending" class="type-caption text-fg-muted">
            {{ t('berths.form.terminalsLoading') }}
          </p>
          <div v-else class="flex flex-wrap gap-2">
            <label
              v-for="terminal in choices"
              :key="terminal.id"
              class="inline-flex h-control items-center gap-2 rounded-control border bg-card px-3 type-body-m text-fg"
              :class="[
                errors.terminal_ids ? 'border-status-danger-border' : 'border-edge-strong',
                terminal.selectable ? 'cursor-pointer' : 'opacity-60',
              ]"
            >
              <input
                :id="`berth-terminal-${terminal.id}`"
                type="checkbox"
                class="size-4 accent-brand"
                :checked="form.terminal_ids.includes(terminal.id)"
                :disabled="readOnly || !terminal.selectable"
                @change="toggleTerminal(terminal.id, $event.target.checked)"
              />
              <span class="type-mono">{{ terminal.code }}</span>
              <span>{{ terminal.name }}</span>
              <span v-if="!terminal.is_active" class="type-caption text-fg-muted">
                ({{ t('status.INACTIVE') }})
              </span>
            </label>
          </div>
          <p
            v-if="errors.terminal_ids"
            id="berth-terminals-error"
            class="type-caption text-status-danger-fg"
          >
            {{ errors.terminal_ids }}
          </p>
          <p v-else id="berth-terminals-hint" class="type-caption text-fg-muted">
            {{ t('berths.form.terminalsHint') }}
          </p>
        </fieldset>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-4">
          <AtlInput
            v-for="[field, label] in numberInputs"
            :id="`berth-${field}`"
            :key="field"
            v-model="form[field]"
            :label="t(`berths.form.${label}`)"
            :error="errors[field]"
            :disabled="readOnly"
            inputmode="decimal"
            dir="ltr"
            autocomplete="off"
          />
          <AtlInput
            id="berth-depth_datum"
            v-model="form.depth_datum"
            :label="t('berths.form.depthDatum')"
            :hint="t('berths.form.depthDatumHint')"
            :error="errors.depth_datum"
            :disabled="readOnly"
            maxlength="40"
            autocomplete="off"
            autocapitalize="characters"
          />
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-4">
          <AtlInput
            id="berth-latitude"
            v-model="form.latitude"
            :label="t('points.latitude')"
            :hint="t('berths.form.optional')"
            :error="errors.latitude"
            :disabled="readOnly"
            inputmode="decimal"
            dir="ltr"
            autocomplete="off"
          />
          <AtlInput
            id="berth-longitude"
            v-model="form.longitude"
            :label="t('points.longitude')"
            :hint="t('berths.form.optional')"
            :error="errors.longitude"
            :disabled="readOnly"
            inputmode="decimal"
            dir="ltr"
            autocomplete="off"
          />
        </div>
      </section>

      <div class="flex flex-wrap justify-end gap-3">
        <RouterLink
          :to="{ name: 'berths' }"
          class="inline-flex h-control items-center rounded-control border border-edge-strong bg-card px-4 type-strong-m text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          {{ t('berths.form.cancel') }}
        </RouterLink>
        <AtlButton type="submit" :loading="saving" :disabled="readOnly || !dirty">
          <AppIcon name="save" />
          {{ t('berths.form.save') }}
        </AtlButton>
      </div>
    </form>

    <BerthStatusDialog
      v-model:visible="status.dialog.value"
      :code="berth?.code"
      :action="status.target.value?.action"
      :loading="status.working.value != null"
      @confirm="status.confirm"
    />
    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('berths.subject')"
      :reloading="reloading"
      @reload="reload"
    >
      <template v-if="berth">{{ berth.code }}{{ berth.name ? ` · ${berth.name}` : '' }}</template>
    </AtlConflictDialog>
  </div>
</template>
