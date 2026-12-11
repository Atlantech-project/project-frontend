<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import AppIcon from '@/components/AppIcon.vue'
import AtlEmptyState from '@/components/states/AtlEmptyState.vue'
import AtlErrorState from '@/components/states/AtlErrorState.vue'
import AtlLoadingState from '@/components/states/AtlLoadingState.vue'
import AtlAlert from '@/components/ui/AtlAlert.vue'
import AtlButton from '@/components/ui/AtlButton.vue'
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import AtlSelect from '@/components/ui/AtlSelect.vue'
import { errorMessage } from '@/api/errors'
import { resourceKeys, useResourceList } from '@/composables/useResource'
import DeactivateUserDialog from './DeactivateUserDialog.vue'
import { useTerminalOptions } from '@/features/terminals/useTerminalOptions'
import { useDeactivate } from './useDeactivate'
import { useUserLabels } from './useUserLabels'
import {
  ASSIGNABLE_ROLES,
  PAGE_SIZE,
  STATUS_FILTERS,
  listAllUsers,
  userActions,
  userParams,
  users,
  inBrowser,
} from './users'

const i18n = useI18n()
const { t } = i18n
const { options: terminalOptions, byId: terminalsById } = useTerminalOptions()
const labels = useUserLabels({ terminals: terminalsById })

const filters = reactive({ q: '', status: '', role: '', terminal: '' })
const page = ref(1)

// The search box waits for a pause in typing before asking the server.
const search = ref('')
let searchTimer
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (filters.q = value), 300)
})
watch(filters, () => (page.value = 1))

const filtered = computed(
  () => !!filters.q.trim() || !!filters.status || !!filters.role || !!filters.terminal,
)
function clearFilters() {
  search.value = ''
  Object.assign(filters, { q: '', status: '', role: '', terminal: '' })
}

// Without a role or terminal the server pages the list. With either, every matching user is
// loaded once (listAllUsers) and filtered and paged here, since GET /users has neither filter.
const byRole = computed(() => !!filters.role || !!filters.terminal)
const params = computed(() => userParams({ ...filters, page: page.value }))
const serverPage = useResourceList(users, params, { enabled: () => !byRole.value })

const allParams = computed(() => ({ q: filters.q, status: filters.status }))
const everyone = useQuery({
  queryKey: computed(() => [...resourceKeys(users.path).lists, 'all', allParams.value]),
  queryFn: () => listAllUsers(allParams.value),
  enabled: byRole,
  placeholderData: keepPreviousData,
})
const roleRows = computed(() => inBrowser(everyone.data.value ?? [], filters))

const active = computed(() => (byRole.value ? everyone : serverPage))
const isPending = computed(() => active.value.isPending.value)
const isError = computed(() => active.value.isError.value)
const error = computed(() => active.value.error.value)
const isFetching = computed(() => active.value.isFetching.value)
const refetch = () => active.value.refetch()

const items = computed(() =>
  byRole.value
    ? roleRows.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE)
    : serverPage.items.value,
)
const total = computed(() =>
  byRole.value ? roleRows.value.length : (serverPage.meta.value?.total ?? 0),
)
const lastPage = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const firstRow = computed(() => (total.value ? (page.value - 1) * PAGE_SIZE + 1 : 0))
const lastRow = computed(() => firstRow.value + items.value.length - (items.value.length ? 1 : 0))

const deactivate = useDeactivate()

// Inactive rows get Activate in the same place, so every row has two buttons.
const queryClient = useQueryClient()
const activating = ref(null)
const activateError = ref(null)
async function activate(user) {
  activating.value = user.id
  activateError.value = null
  try {
    await userActions.activate(user.id, user.version)
  } catch (err) {
    activateError.value = err
  } finally {
    activating.value = null
    queryClient.invalidateQueries({ queryKey: resourceKeys(users.path).all })
  }
}

const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-23 User Management (FE-045), Figma "P-23 / User Management / Normal": the port's user
     accounts with search, role and status filters, Create User, and Deactivate. The role filter
     and terminal filters work in the browser (decided 2026-12-04 and 2026-12-09) until GET /users
     has them. -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('users.intro') }}</p>
      <RouterLink
        :to="{ name: 'user-new' }"
        class="inline-flex h-control items-center gap-2 rounded-control bg-brand px-4 type-strong-m text-fg-inverse transition-colors hover:bg-brand-hover focus-visible:shadow-focus focus-visible:outline-none"
      >
        <AppIcon name="plus" />
        {{ t('users.create') }}
      </RouterLink>
    </div>

    <AtlAlert v-if="deactivate.error.value || activateError" tone="danger" live="assertive">
      {{ errorMessage(deactivate.error.value || activateError, i18n) }}
    </AtlAlert>

    <form class="flex flex-wrap items-start gap-3" role="search" @submit.prevent>
      <div class="w-[280px]">
        <AtlInput
          v-model="search"
          type="search"
          :label="t('users.filters.search')"
          :placeholder="t('users.filters.searchPlaceholder')"
        />
      </div>
      <div class="w-[200px]">
        <AtlField id="users-role" :label="t('users.filters.role')">
          <AtlSelect
            id="users-role"
            v-model="filters.role"
            :options="[
              { value: '', label: t('users.filters.allRoles') },
              ...ASSIGNABLE_ROLES.map((role) => ({ value: role, label: labels.role(role) })),
            ]"
          />
        </AtlField>
      </div>
      <div class="w-[200px]">
        <AtlField id="users-terminal" :label="t('users.filters.terminal')">
          <AtlSelect
            id="users-terminal"
            v-model="filters.terminal"
            auto-dir
            :options="[
              { value: '', label: t('users.filters.allTerminals') },
              ...terminalOptions.map((terminal) => ({
                value: String(terminal.id),
                label: labels.terminal(terminal.id),
              })),
            ]"
          />
        </AtlField>
      </div>
      <div class="w-[200px]">
        <AtlField id="users-status" :label="t('users.filters.status')">
          <AtlSelect
            id="users-status"
            v-model="filters.status"
            :options="
              STATUS_FILTERS.map((value) => ({
                value,
                label: t(`users.filters.statuses.${value || 'all'}`),
              }))
            "
          />
        </AtlField>
      </div>
    </form>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-11 items-center justify-between gap-3 px-4">
        <h2 class="type-strong-m text-fg">{{ t('users.table.title') }}</h2>
        <p v-if="total" class="type-caption text-fg-muted" aria-live="polite">
          {{ t('users.table.count', total) }}
        </p>
      </header>

      <div v-if="isPending" class="border-t border-edge">
        <AtlLoadingState :rows="6" />
      </div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('users.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!items.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'users.empty.filteredTitle' : 'users.empty.title')"
          :message="t(filtered ? 'users.empty.filteredBody' : 'users.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('users.empty.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <template v-else>
        <div class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
          <table class="w-full min-w-[960px] text-start">
            <thead class="border-y border-edge bg-subtle">
              <tr class="h-11">
                <th
                  v-for="column in ['name', 'username', 'role', 'terminal', 'active', 'actions']"
                  :key="column"
                  scope="col"
                  class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
                >
                  {{ t(`users.columns.${column}`) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="user in items"
                :key="user.id"
                class="h-16 border-b border-edge last:border-0"
              >
                <td class="px-4 type-strong-s whitespace-nowrap text-fg">{{ user.name }}</td>
                <td class="px-4 type-body-s text-fg">{{ user.username }}</td>
                <td class="px-4 type-body-s text-fg">{{ labels.role(user.active_role?.role) }}</td>
                <td
                  class="px-4 type-body-s whitespace-nowrap text-fg"
                  :title="labels.terminal(user.active_role?.terminal_id)"
                >
                  <bdi>{{ labels.terminal(user.active_role?.terminal_id, { short: true }) }}</bdi>
                </td>
                <td class="px-4"><AtlStatusBadge :value="labels.status(user)" /></td>
                <td class="px-4">
                  <div class="flex gap-3">
                    <RouterLink
                      :to="{ name: 'user-details', params: { id: user.id } }"
                      :class="rowButton"
                    >
                      <AppIcon name="eye" />
                      {{ t('users.table.open') }}
                    </RouterLink>
                    <button
                      v-if="user.is_active"
                      type="button"
                      :class="rowButton"
                      @click="deactivate.ask(user)"
                    >
                      <AppIcon name="ban" />
                      {{ t('users.table.deactivate') }}
                    </button>
                    <button
                      v-else
                      type="button"
                      :class="rowButton"
                      :disabled="activating === user.id"
                      @click="activate(user)"
                    >
                      <AppIcon name="check" />
                      {{ t('users.table.activate') }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer class="flex items-center justify-between gap-3 border-t border-edge px-4 py-2.5">
          <p class="type-caption text-fg-muted">
            {{ t('users.table.shown', { from: firstRow, to: lastRow, total }) }}
          </p>
          <div class="flex items-center gap-3">
            <p class="type-caption text-fg-muted">
              {{ t('users.table.page', { page, pages: lastPage }) }}
            </p>
            <AtlButton
              variant="secondary"
              size="sm"
              :label="t('users.table.previous')"
              :disabled="page <= 1"
              @click="page--"
            />
            <AtlButton
              variant="secondary"
              size="sm"
              :label="t('users.table.next')"
              :disabled="page >= lastPage"
              @click="page++"
            />
          </div>
        </footer>
      </template>
    </section>

    <DeactivateUserDialog
      v-model:visible="deactivate.open.value"
      :user="deactivate.target.value"
      :refused="deactivate.refused.value"
      :busy="deactivate.busy.value"
      @confirm="deactivate.confirm()"
    />
  </div>
</template>
