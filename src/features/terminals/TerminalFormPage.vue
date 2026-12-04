<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlIcon from '@/components/AtlIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlPointsTable from '@/components/points/AtlPointsTable.vue'
import AtlMap from '@/components/map/AtlMap.vue'
import { boundaryPoints } from '@/components/points/points'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { describedBy, inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { resourceKeys, useResourceItem } from '@/composables/useResource'
import {
  TERMINAL_TYPES,
  portArea,
  createBody,
  terminalErrors,
  terminalForm,
  terminals,
  updateBody,
} from './terminals'

const i18n = useI18n()
const { t } = i18n
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const keys = resourceKeys(terminals.path)

const isNew = computed(() => route.name === 'terminal-new')
const terminalId = computed(() => (isNew.value ? null : route.params.id))
const {
  data: terminal,
  isPending,
  isError,
  error: loadError,
  refetch,
} = useResourceItem(terminals, terminalId)

// A terminal opened from the list has berths_count but not its berths: ask for the detail.
watch(
  terminal,
  (record) => {
    if (record && !('berths' in record)) refetch()
  },
  { immediate: true },
)

const form = reactive(terminalForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const toggling = ref(false)
const readOnly = ref(false)

function fill(record) {
  Object.assign(form, terminalForm(record))
  errors.value = {}
  formError.value = ''
}
watch(
  () => terminal.value?.version,
  () => fill(terminal.value),
  { immediate: true },
)

const dirty = computed(
  () => isNew.value || JSON.stringify(form) !== JSON.stringify(terminalForm(terminal.value)),
)
const errorCount = computed(() => Object.keys(errors.value).length)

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
  const found = terminalErrors(form, { isNew: isNew.value })
  errors.value = Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
  if (errorCount.value) return
  saving.value = true
  try {
    const record = isNew.value
      ? await terminals.create(createBody(form))
      : await terminals.update(terminal.value.id, updateBody(form, terminal.value.version))
    keep(record)
    router.push({ name: 'terminals', query: { saved: record.code } })
  } catch (err) {
    showError(err)
  } finally {
    saving.value = false
  }
}

async function toggleActive() {
  formError.value = ''
  toggling.value = true
  try {
    keep(
      await terminals.setActive(
        terminal.value.id,
        !terminal.value.is_active,
        terminal.value.version,
      ),
    )
  } catch (err) {
    showError(err)
  } finally {
    toggling.value = false
  }
}

// 409: someone else saved first. Reload shows the latest terminal.
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    const latest = await queryClient.fetchQuery({
      queryKey: keys.detail(terminalId.value),
      queryFn: () => terminals.get(terminalId.value),
      staleTime: 0,
    })
    fill(latest)
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

// The map: the port boundary for context, and this terminal's boundary as it is being edited.
const { data: port } = useQuery({ queryKey: ['/port-profile', 'area'], queryFn: portArea })
const mapShapes = computed(() => [
  {
    id: 'port',
    kind: 'area',
    tone: 'muted',
    name: t('terminals.form.mapPort'),
    points: boundaryPoints(port.value?.boundary),
  },
  {
    id: 'terminal',
    kind: 'area',
    tone: 'teal',
    name: form.name.trim() || t('terminals.form.mapTerminal'),
    points: form.boundary,
    numbered: true,
  },
])

const selectClass = computed(() => [
  ...inputClasses({ invalid: !!errors.value.terminal_type }),
  'appearance-none pe-8',
])
</script>

<!-- P-27 Terminal Management, create and edit (FE-048), Figma "P-27 / Terminal Management /
     Create Terminal": code and type are set once (the API refuses them later); name and the
     boundary points can change. The berths linked to the terminal are listed read-only (P-28). -->
<template>
  <div class="flex flex-col gap-3">
    <nav class="flex flex-col gap-2" :aria-label="t('terminals.form.breadcrumb')">
      <p class="type-body-m text-fg">
        {{ t('terminals.title') }} /
        {{ isNew ? t('terminals.form.newTitle') : (terminal?.name ?? '') }}
      </p>
      <RouterLink :to="{ name: 'terminals' }" class="type-body-m text-fg-link hover:underline">
        {{ t('terminals.form.back') }}
      </RouterLink>
    </nav>

    <AtlLoadingState v-if="!isNew && isPending" />
    <AtlErrorState
      v-else-if="!isNew && isError"
      :title="t('terminals.form.loadError')"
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

      <section class="flex flex-col gap-4 rounded-control border border-edge bg-subtle p-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="type-strong-m text-fg">
            {{ isNew ? t('terminals.form.newTitle') : t('terminals.form.editTitle') }}
          </h2>
          <div v-if="!isNew" class="flex items-center gap-3">
            <AtlStatusBadge :value="terminal.is_active ? 'ACTIVE' : 'INACTIVE'" />
            <AtlButton
              size="sm"
              variant="secondary"
              :loading="toggling"
              :disabled="readOnly"
              @click="toggleActive"
            >
              <AppIcon :name="terminal.is_active ? 'ban' : 'check'" />
              {{ t(terminal.is_active ? 'terminals.form.deactivate' : 'terminals.form.activate') }}
            </AtlButton>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-[200px_minmax(0,1fr)_260px]">
          <AtlInput
            id="terminal-code"
            v-model="form.code"
            :label="t('terminals.form.code')"
            :hint="isNew ? t('terminals.form.codeHint') : t('terminals.form.fixed')"
            :error="errors.code"
            :disabled="!isNew || readOnly"
            class="font-mono"
            maxlength="20"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
          />
          <AtlInput
            id="terminal-name"
            v-model="form.name"
            :label="t('terminals.form.name')"
            :error="errors.name"
            :disabled="readOnly"
            maxlength="120"
            autocomplete="off"
          />
          <AtlField
            id="terminal-type"
            :label="t('terminals.form.type')"
            :hint="isNew ? '' : t('terminals.form.fixed')"
            :error="errors.terminal_type"
          >
            <div class="relative">
              <select
                id="terminal-type"
                v-model="form.terminal_type"
                :class="selectClass"
                :disabled="!isNew || readOnly"
                :aria-describedby="
                  describedBy('terminal-type', {
                    error: errors.terminal_type,
                    hint: isNew ? '' : t('terminals.form.fixed'),
                  })
                "
              >
                <option value="" disabled>{{ t('terminals.form.typePlaceholder') }}</option>
                <option v-for="type in TERMINAL_TYPES" :key="type" :value="type">
                  {{ t(`terminals.types.${type}`) }}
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
        <p v-if="form.terminal_type === 'NON_CONTAINER'" class="type-caption text-fg-muted">
          {{ t('terminals.form.nonContainerNote') }}
        </p>

        <AtlPointsTable
          v-model="form.boundary"
          name="boundary"
          :title="t('points.boundaryTitle', form.boundary.length)"
          :add-label="t('points.addPoint')"
          :empty-text="t('terminals.form.boundaryEmpty')"
          :errors="errors"
          :list-error="errors.boundary || errors.boundary_coordinates"
          :disabled="readOnly"
        />
        <AtlMap :shapes="mapShapes" :center="port?.center" :label="t('terminals.form.mapTitle')" />
      </section>

      <section
        v-if="!isNew"
        class="overflow-hidden rounded-control border border-edge bg-card"
        aria-labelledby="terminal-berths"
      >
        <header class="flex h-11 items-center justify-between px-4">
          <h2 id="terminal-berths" class="type-strong-m text-fg">
            {{ t('terminals.form.berths') }}
          </h2>
          <p class="type-caption text-fg-muted">{{ t('terminals.form.berthsHint') }}</p>
        </header>
        <p v-if="!terminal.berths?.length" class="border-t border-edge px-4 py-5 text-fg-muted">
          {{ t('terminals.form.noBerths') }}
        </p>
        <table v-else class="w-full text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-10">
              <th
                v-for="column in ['code', 'name', 'status']"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s text-fg"
              >
                {{ t(`terminals.berthsTable.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="berth in terminal.berths"
              :key="berth.id"
              class="h-11 border-b border-edge last:border-0"
            >
              <td class="px-4 type-mono text-fg">{{ berth.code }}</td>
              <td class="px-4 type-body-s text-fg">{{ berth.name ?? '—' }}</td>
              <td class="px-4"><AtlStatusBadge :value="berth.status" /></td>
            </tr>
          </tbody>
        </table>
      </section>

      <div class="flex flex-wrap justify-end gap-3">
        <RouterLink
          :to="{ name: 'terminals' }"
          class="inline-flex h-control items-center rounded-control border border-edge-strong bg-card px-4 type-strong-m text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          {{ t('terminals.form.cancel') }}
        </RouterLink>
        <AtlButton type="submit" :loading="saving" :disabled="readOnly || !dirty">
          <AppIcon name="save" />
          {{ t('terminals.form.save') }}
        </AtlButton>
      </div>
    </form>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('terminals.subject')"
      :reloading="reloading"
      @reload="reload"
    >
      <template v-if="terminal">{{ terminal.code }} · {{ terminal.name }}</template>
    </AtlConflictDialog>
  </div>
</template>
