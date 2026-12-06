<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlIcon from '@/components/AtlIcon.vue'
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
import { errorMessage } from '@/api/errors'
import { invalidateResource, useResourceList } from '@/composables/useResource'
import { STATUS_FILTERS, TYPE_FILTERS, terminalParams, terminals } from './terminals'

const i18n = useI18n()
const { t } = i18n
const route = useRoute()
// Back from create or edit: ?saved=<code> shows which terminal was saved.
const savedCode = computed(() => route.query.saved ?? '')

const filters = reactive({ q: '', type: '', status: '' })

// The search box waits for a pause in typing before asking the server.
const search = ref('')
let searchTimer
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (filters.q = value), 300)
})

const filtered = computed(() => !!filters.q.trim() || !!filters.type || !!filters.status)
function clearFilters() {
  search.value = ''
  Object.assign(filters, { q: '', type: '', status: '' })
}

const params = computed(() => terminalParams(filters))
const { items, meta, isPending, isError, error, isFetching, refetch } = useResourceList(
  terminals,
  params,
)
const total = computed(() => meta.value?.total ?? items.value.length)

// Activate / Deactivate from the list, like Users and Berths. Activate runs at once;
// Deactivate asks first.
const queryClient = useQueryClient()
const confirming = ref(null)
const working = ref(null)
const statusError = ref('')
const notice = ref('')

async function setActive(terminal, active) {
  working.value = terminal.id
  statusError.value = ''
  notice.value = ''
  try {
    await terminals.setActive(terminal.id, active, terminal.version)
    confirming.value = null
    notice.value = t(active ? 'terminals.status.activated' : 'terminals.status.deactivated', {
      code: terminal.code,
    })
    await invalidateResource(queryClient, terminals.path)
  } catch (err) {
    statusError.value = errorMessage(err, i18n)
  } finally {
    working.value = null
  }
}
function act(terminal) {
  if (terminal.is_active) {
    statusError.value = ''
    confirming.value = terminal
  } else {
    setActive(terminal, true)
  }
}
const dialogOpen = computed({
  get: () => !!confirming.value,
  set: (open) => {
    if (!open) confirming.value = null
  },
})

const selectClass = [...inputClasses(), 'appearance-none pe-8']
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-27 Terminal Management (FE-048), Figma "P-27 / Terminal Management": the port's terminals
     with search, type and status filters, Create Terminal and Edit. Fields follow the API
     (decided 2026-12-04): the code is shown; cargo types and the licence bar have no API yet. -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('terminals.intro') }}</p>
      <RouterLink
        :to="{ name: 'terminal-new' }"
        class="inline-flex h-control items-center gap-2 rounded-control bg-brand px-4 type-strong-m text-fg-inverse transition-colors hover:bg-brand-hover focus-visible:shadow-focus focus-visible:outline-none"
      >
        <AppIcon name="plus" />
        {{ t('terminals.create') }}
      </RouterLink>
    </div>

    <AtlAlert v-if="statusError && !confirming" tone="danger" live="assertive">
      {{ statusError }}
    </AtlAlert>
    <AtlAlert v-else-if="notice" tone="success">{{ notice }}</AtlAlert>
    <AtlAlert v-else-if="savedCode" tone="success">
      {{ t('terminals.saved', { code: savedCode }) }}
    </AtlAlert>

    <form class="flex flex-wrap items-start gap-3" role="search" @submit.prevent>
      <div class="w-[340px]">
        <AtlInput
          v-model="search"
          type="search"
          :label="t('terminals.filters.search')"
          :placeholder="t('terminals.filters.searchPlaceholder')"
        />
      </div>
      <div class="w-[220px]">
        <AtlField id="terminals-type" :label="t('terminals.filters.type')">
          <div class="relative">
            <select id="terminals-type" v-model="filters.type" :class="selectClass">
              <option v-for="value in TYPE_FILTERS" :key="value" :value="value">
                {{ value ? t(`terminals.types.${value}`) : t('terminals.filters.allTypes') }}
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
        <AtlField id="terminals-status" :label="t('terminals.filters.status')">
          <div class="relative">
            <select id="terminals-status" v-model="filters.status" :class="selectClass">
              <option v-for="value in STATUS_FILTERS" :key="value" :value="value">
                {{ t(`terminals.filters.statuses.${value || 'all'}`) }}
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

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-11 items-center justify-between gap-3 px-4">
        <h2 class="type-strong-m text-fg">{{ t('terminals.table.title') }}</h2>
        <p v-if="total" class="type-caption text-fg-muted" aria-live="polite">
          {{ t('terminals.table.count', total) }}
        </p>
      </header>

      <div v-if="isPending" class="border-t border-edge">
        <AtlLoadingState />
      </div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('terminals.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'terminals.empty.filteredTitle' : 'terminals.empty.title')"
          :message="t(filtered ? 'terminals.empty.filteredBody' : 'terminals.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('terminals.empty.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <div v-else class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
        <table class="w-full min-w-[860px] text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-11">
              <th
                v-for="column in ['code', 'name', 'type', 'berths', 'status', 'actions']"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s text-fg"
              >
                {{ t(`terminals.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="terminal in items"
              :key="terminal.id"
              class="h-13 border-b border-edge last:border-0"
            >
              <td class="px-4 type-mono text-fg">{{ terminal.code }}</td>
              <td class="px-4 type-strong-s text-fg">{{ terminal.name }}</td>
              <td class="px-4 type-body-s text-fg">
                {{ t(`terminals.types.${terminal.terminal_type}`) }}
              </td>
              <td class="px-4 type-body-s text-fg">{{ terminal.berths_count ?? '—' }}</td>
              <td class="px-4">
                <AtlStatusBadge :value="terminal.is_active ? 'ACTIVE' : 'INACTIVE'" />
              </td>
              <td class="px-4">
                <div class="flex items-center gap-2">
                  <RouterLink
                    :to="{ name: 'terminal-edit', params: { id: terminal.id } }"
                    :class="rowButton"
                    :aria-label="t('terminals.table.editRow', { name: terminal.name })"
                  >
                    <AppIcon name="pencil" />
                    {{ t('terminals.table.edit') }}
                  </RouterLink>
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="working === terminal.id"
                    :aria-label="
                      t(
                        terminal.is_active
                          ? 'terminals.table.deactivateRow'
                          : 'terminals.table.activateRow',
                        { name: terminal.name },
                      )
                    "
                    @click="act(terminal)"
                  >
                    <AppIcon :name="terminal.is_active ? 'ban' : 'check'" />
                    {{
                      t(
                        terminal.is_active
                          ? 'terminals.form.deactivate'
                          : 'terminals.form.activate',
                      )
                    }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <AtlDialog
      v-model:visible="dialogOpen"
      :title="t('terminals.status.confirmTitle', { code: confirming?.code ?? '' })"
    >
      <p class="type-body-m text-fg">
        {{ t('terminals.status.confirmBody', { name: confirming?.name ?? '' }) }}
      </p>
      <AtlAlert v-if="statusError" tone="danger" live="assertive">{{ statusError }}</AtlAlert>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('terminals.form.cancel')"
          @click="confirming = null"
        />
        <AtlButton :loading="working != null" @click="setActive(confirming, false)">
          <AppIcon name="ban" />
          {{ t('terminals.form.deactivate') }}
        </AtlButton>
      </template>
    </AtlDialog>
  </div>
</template>
