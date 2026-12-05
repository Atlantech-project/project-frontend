<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlIcon from '@/components/AtlIcon.vue'
import AtlConflictDialog from '@/components/AtlConflictDialog.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlDialog from '@/components/ui/AtlDialog.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import { ROLES } from '@/app/roles'
import { resourceKeys, useResourceList } from '@/composables/useResource'
import { useSessionStore } from '@/stores/session'
import ConstraintDialog from './ConstraintDialog.vue'
import TideSetsDialog from './TideSetsDialog.vue'
import {
  PAGE_SIZE,
  STATE_FILTERS,
  TYPES_PATH,
  canClose,
  canEdit,
  constraintParams,
  constraints,
  fromLocalInput,
  lookups,
  missingHardLimits,
} from './safety'
import { useSafetyLabels } from './useSafetyLabels'

const i18n = useI18n()
const { t } = i18n
const labels = useSafetyLabels()
const session = useSessionStore()
const queryClient = useQueryClient()
const keys = resourceKeys(constraints.path)
// The Marine Safety Officer changes the constraints; other readers only see them.
const canManage = computed(() => session.role === ROLES.MARINE_SAFETY_OFFICER)

// ---- Reference lists for names and the form ----
const lookup = (key, fn) => useQuery({ queryKey: ['safety-lookup', key], queryFn: fn })
const { data: types } = useQuery({ queryKey: [TYPES_PATH, 'list'], queryFn: lookups.types })
const { data: terminals } = lookup('terminals', lookups.terminals)
const { data: berths } = lookup('berths', lookups.berths)
const { data: imdgClasses } = lookup('imdg', lookups.imdgClasses)
const { data: categories } = lookup('equipment', lookups.equipmentCategories)
const names = computed(() => ({
  terminals: terminals.value ?? [],
  berths: berths.value ?? [],
  categories: categories.value ?? [],
}))
const missing = computed(() => missingHardLimits(types.value ?? []))

// ---- List ----
const filters = reactive({ state: '', type: '', terminal: '' })
const page = ref(1)
watch(filters, () => (page.value = 1))
const filtered = computed(() => !!(filters.state || filters.type || filters.terminal))
function clearFilters() {
  Object.assign(filters, { state: '', type: '', terminal: '' })
}
const params = computed(() => constraintParams({ ...filters, page: page.value }))
const { items, meta, isPending, isError, error, isFetching, refetch } = useResourceList(
  constraints,
  params,
)
const total = computed(() => meta.value?.total ?? 0)
const lastPage = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const typeOf = (row) =>
  row.constraint_type ?? (types.value ?? []).find((x) => x.id === row.constraint_type_id)

const notice = ref('')
const pageError = ref('')
const readOnly = ref(false)

function changed() {
  queryClient.invalidateQueries({ queryKey: keys.all })
  queryClient.invalidateQueries({ queryKey: [TYPES_PATH] })
}

// ---- Add / edit ----
const formOpen = ref(false)
const editing = ref(null)
function start(row) {
  notice.value = ''
  pageError.value = ''
  editing.value = row
  formOpen.value = true
}
function saved(record, isNew) {
  const name = labels.typeName(typeOf(record))
  notice.value = t(isNew ? 'safety.created' : 'safety.saved', { name })
  changed()
}

// ---- Close a constraint in force: now, or at a later time before its current end ----
const closing = ref(null)
const closeAt = ref('')
const closeError = ref('')
const closeBusy = ref(false)
function askClose(row) {
  notice.value = ''
  pageError.value = ''
  closing.value = row
  closeAt.value = ''
  closeError.value = ''
}
async function close() {
  closeError.value = ''
  closeBusy.value = true
  try {
    const record = await constraints.close(closing.value.id, {
      activeTo: fromLocalInput(closeAt.value),
      version: closing.value.version,
    })
    closing.value = null
    notice.value = t('safety.closed', { name: labels.typeName(typeOf(record)) })
    changed()
  } catch (err) {
    const problem = toApiError(err)
    if (problem.isConflict) {
      closing.value = null
      conflict.value = true
    } else if (problem.code === 'LICENSE_READ_ONLY') {
      closing.value = null
      readOnly.value = true
    } else if (problem.isValidation) {
      closeError.value =
        Object.values(fieldMessages(problem, i18n))[0] ?? errorMessage(problem, i18n)
    } else closeError.value = errorMessage(problem, i18n)
  } finally {
    closeBusy.value = false
  }
}
const closeOpen = computed({
  get: () => !!closing.value,
  set: (open) => {
    if (!open) closing.value = null
  },
})

// ---- Tide sets ----
const tideOpen = ref(false)

// 409: someone else changed the constraint first. Reload shows the latest list.
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    await refetch()
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

const selectClass = [...inputClasses(), 'appearance-none pe-8']
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
const columns = computed(() => [
  'type',
  'scope',
  'value',
  'from',
  'to',
  'state',
  ...(canManage.value ? ['actions'] : []),
])
</script>

<!-- P-59 Safety Constraints (FE-076), Figma "P-59 / Safety Constraints": the limits the
     recommendations must respect, filtered by state, type and terminal, with Create Constraint,
     Edit, Close and the tide constituent sets for the Marine Safety Officer. A warning lists the
     hard-limit types with no port-wide constraint in force (the AI stops without them). -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <p class="max-w-[920px] type-body-l text-fg-muted">{{ t('safety.intro') }}</p>
      <AtlButton v-if="canManage" :disabled="readOnly" @click="start(null)">
        <AppIcon name="plus" />
        {{ t('safety.create') }}
      </AtlButton>
    </div>

    <AtlAlert v-if="missing.length" tone="warning" :title="t('safety.missing.title')">
      <p>{{ t('safety.missing.body') }}</p>
      <ul class="list-disc ps-5">
        <li v-for="type in missing" :key="type.id">{{ labels.typeName(type) }}</li>
      </ul>
    </AtlAlert>

    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="pageError" tone="danger" live="assertive">{{ pageError }}</AtlAlert>
    <AtlAlert v-else-if="notice" tone="success">{{ notice }}</AtlAlert>

    <div class="flex flex-wrap items-end justify-between gap-3">
      <form class="flex flex-wrap items-start gap-3" role="search" @submit.prevent>
        <div class="w-[220px]">
          <AtlField id="safety-state" :label="t('safety.filters.state')">
            <div class="relative">
              <select id="safety-state" v-model="filters.state" :class="selectClass">
                <option v-for="value in STATE_FILTERS" :key="value" :value="value">
                  {{ value ? t(`safety.states.${value}`) : t('safety.filters.allStates') }}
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
        <div class="w-[260px]">
          <AtlField id="safety-type" :label="t('safety.filters.type')">
            <div class="relative">
              <select id="safety-type" v-model="filters.type" :class="selectClass">
                <option value="">{{ t('safety.filters.allTypes') }}</option>
                <option v-for="type in types ?? []" :key="type.id" :value="String(type.id)">
                  {{ labels.typeName(type) }}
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
        <div class="w-[220px]">
          <AtlField id="safety-terminal" :label="t('safety.filters.terminal')">
            <div class="relative">
              <select id="safety-terminal" v-model="filters.terminal" :class="selectClass">
                <option value="">{{ t('safety.filters.allAreas') }}</option>
                <option v-for="item in terminals ?? []" :key="item.id" :value="String(item.id)">
                  {{ item.name }}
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
      </form>
      <AtlButton variant="secondary" @click="tideOpen = true">
        <AppIcon name="layers" />
        {{ t('safety.tide.open') }}
      </AtlButton>
    </div>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-11 items-center justify-between gap-3 px-4">
        <h2 class="type-strong-m text-fg">{{ t('safety.table.title') }}</h2>
        <p v-if="total" class="type-caption text-fg-muted" aria-live="polite">
          {{ t('safety.table.count', total) }}
        </p>
      </header>
      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('safety.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'safety.empty.filteredTitle' : 'safety.empty.title')"
          :message="t(filtered ? 'safety.empty.filteredBody' : 'safety.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('safety.empty.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <template v-else>
        <div class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
          <table class="w-full min-w-[1040px] text-start">
            <thead class="border-y border-edge bg-subtle">
              <tr class="h-11">
                <th
                  v-for="column in columns"
                  :key="column"
                  scope="col"
                  class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
                >
                  {{ t(`safety.table.${column}`) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in items"
                :key="row.id"
                class="h-14 border-b border-edge last:border-0"
              >
                <td class="px-4 py-2">
                  <p class="type-strong-s text-fg">{{ labels.typeName(typeOf(row)) }}</p>
                  <p v-if="typeOf(row)?.is_hard_safety_limit" class="type-caption text-fg-muted">
                    {{ t('safety.table.hardLimit') }}
                  </p>
                </td>
                <td class="px-4 py-2 type-body-s text-fg">
                  <p>{{ labels.scope(row, names).place }}</p>
                  <p
                    v-for="extra in labels.scope(row, names).extra"
                    :key="extra"
                    class="type-caption text-fg-muted"
                  >
                    {{ extra }}
                  </p>
                </td>
                <td class="px-4 type-body-s whitespace-nowrap text-fg">
                  {{ labels.value(row, typeOf(row)) }}
                </td>
                <td class="px-4 type-body-s whitespace-nowrap text-fg">
                  {{ labels.dateTime(row.active_from) }}
                </td>
                <td class="px-4 type-body-s whitespace-nowrap text-fg">
                  <span v-if="row.active_to">{{ labels.dateTime(row.active_to) }}</span>
                  <span v-else class="text-fg-muted">{{ t('safety.table.openEnded') }}</span>
                </td>
                <td class="px-4">
                  <AtlStatusBadge :value="row.state" :text="t(`safety.states.${row.state}`)" />
                </td>
                <td v-if="canManage" class="px-4">
                  <div class="flex items-center gap-2">
                    <button
                      v-if="canEdit(row)"
                      type="button"
                      :class="rowButton"
                      :disabled="readOnly"
                      :aria-label="
                        t('safety.table.editRow', { name: labels.typeName(typeOf(row)) })
                      "
                      @click="start(row)"
                    >
                      <AppIcon name="pencil" />
                      {{ t('safety.table.edit') }}
                    </button>
                    <button
                      v-if="canClose(row)"
                      type="button"
                      :class="rowButton"
                      :disabled="readOnly"
                      :aria-label="
                        t('safety.table.closeRow', { name: labels.typeName(typeOf(row)) })
                      "
                      @click="askClose(row)"
                    >
                      <AppIcon name="x" />
                      {{ t('safety.table.close') }}
                    </button>
                    <span v-if="!canEdit(row)" class="type-caption text-fg-muted">
                      {{ t('safety.table.history') }}
                    </span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer
          v-if="lastPage > 1"
          class="flex items-center justify-end gap-3 border-t border-edge px-4 py-2.5"
        >
          <p class="type-caption text-fg-muted">
            {{ t('safety.table.page', { page, pages: lastPage }) }}
          </p>
          <AtlButton
            variant="secondary"
            size="sm"
            :label="t('safety.table.previous')"
            :disabled="page <= 1"
            @click="page--"
          />
          <AtlButton
            variant="secondary"
            size="sm"
            :label="t('safety.table.next')"
            :disabled="page >= lastPage"
            @click="page++"
          />
        </footer>
      </template>
    </section>

    <ConstraintDialog
      v-model:visible="formOpen"
      :row="editing"
      :types="types ?? []"
      :terminals="terminals ?? []"
      :berths="berths ?? []"
      :imdg-classes="imdgClasses ?? []"
      :categories="categories ?? []"
      @saved="saved"
      @conflict="conflict = true"
      @read-only="readOnly = true"
    />

    <AtlDialog
      v-model:visible="closeOpen"
      :title="t('safety.close.title', { name: labels.typeName(closing && typeOf(closing)) })"
    >
      <AtlAlert v-if="closeError" tone="danger" live="assertive">{{ closeError }}</AtlAlert>
      <p>{{ t('safety.close.body') }}</p>
      <AtlInput
        id="close-at"
        v-model="closeAt"
        type="datetime-local"
        :label="t('safety.close.at')"
        :hint="t('safety.close.atHint')"
      />
      <AtlAlert tone="warning" :title="t('safety.close.impactTitle')">
        {{ t('safety.close.impact') }}
      </AtlAlert>
      <template #footer>
        <AtlButton variant="secondary" :label="t('safety.close.cancel')" @click="closing = null" />
        <AtlButton :loading="closeBusy" @click="close">
          <AppIcon name="x" />
          {{ t('safety.close.confirm') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <TideSetsDialog
      v-model:visible="tideOpen"
      :can-manage="canManage"
      :read-only="readOnly"
      @read-only="readOnly = true"
    />

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('safety.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
