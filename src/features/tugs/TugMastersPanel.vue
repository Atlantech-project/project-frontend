<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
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
import { resourceKeys, useResourceList } from '@/composables/useResource'
import { useToast } from '@/composables/useToast'
import { tugboats } from './tugboats'
import {
  LINK_FILTERS,
  STATUS_FILTERS,
  byLink,
  createBody,
  freeTugs,
  masterErrors,
  masterForm,
  masterParams,
  tugMasters,
  updateBody,
} from './tugMasters'

defineProps({
  /** the Tug Manager changes the tug masters; the Tug Officer only reads them */
  canManage: { type: Boolean, default: false },
})

const i18n = useI18n()
const { t, te } = i18n
const queryClient = useQueryClient()
const keys = resourceKeys(tugMasters.path)

const filters = reactive({ q: '', status: '', link: '' })
const search = ref('')
let searchTimer
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (filters.q = value), 300)
})
const filtered = computed(() => !!filters.q.trim() || !!filters.status || !!filters.link)
function clearFilters() {
  search.value = ''
  Object.assign(filters, { q: '', status: '', link: '' })
}

const params = computed(() => masterParams(filters))
const { items, isPending, isError, error, isFetching, refetch } = useResourceList(
  tugMasters,
  params,
)
const rows = computed(() => byLink(items.value, filters.link))
const { items: tugs } = useResourceList(tugboats, { per_page: 100 })

const toast = useToast()
const pageError = ref('')
const readOnly = ref(false)

// A refusal message: the API's message key when we have its text, else the generic one.
const fieldText = (problem, field) => {
  const key = problem.fieldErrors?.[field]?.[0]
  return key && te(key) ? t(key) : ''
}

function keep() {
  queryClient.invalidateQueries({ queryKey: keys.lists })
  queryClient.invalidateQueries({ queryKey: resourceKeys(tugboats.path).lists })
}

function refused(err, where) {
  const problem = toApiError(err)
  if (problem.isConflict) {
    closeAll()
    conflict.value = true
  } else if (problem.code === 'LICENSE_READ_ONLY') {
    closeAll()
    readOnly.value = true
  } else if (where === 'form' && problem.isValidation) {
    errors.value = fieldMessages(problem, i18n)
    if (!errorCount.value) formError.value = errorMessage(problem, i18n)
  } else if (where === 'form') formError.value = errorMessage(problem, i18n)
  else if (where === 'link')
    linkError.value = fieldText(problem, 'tugboat_id') || errorMessage(problem, i18n)
  else {
    confirmOpen.value = false
    pageError.value = errorMessage(problem, i18n)
  }
}

// ---- Add / edit ----
const open = ref(false)
const editing = ref(null)
const form = reactive(masterForm(null))
const errors = ref({})
const formError = ref('')
const saving = ref(false)
const errorCount = computed(() => Object.keys(errors.value).length)
const created = ref(null)
const newTugOptions = computed(() => [
  { value: '', label: t('tugMasters.form.noTug') },
  ...freeTugs(tugs.value, null).map((tug) => ({ value: tug.id, label: tug.name })),
])

function start(master) {
  pageError.value = ''
  editing.value = master
  Object.assign(form, masterForm(master))
  errors.value = {}
  formError.value = ''
  open.value = true
}

async function save() {
  formError.value = ''
  const found = masterErrors(form, { isNew: !editing.value })
  errors.value = Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
  if (errorCount.value) return
  saving.value = true
  try {
    if (editing.value) {
      const record = await tugMasters.update(
        editing.value.id,
        updateBody(form, editing.value.version),
      )
      toast.success(t('tugMasters.saved', { name: record.name }))
    } else created.value = await tugMasters.create(createBody(form))
    open.value = false
    keep()
  } catch (err) {
    refused(err, 'form')
  } finally {
    saving.value = false
  }
}

// ---- Link, move or unlink the tug ----
const linkOpen = ref(false)
const linkTarget = ref(null)
const chosenTug = ref(null)
const linkError = ref('')
const linking = ref(false)
const unlinkOpen = ref(false)

function startLink(master) {
  pageError.value = ''
  linkTarget.value = master
  chosenTug.value = master.tugboat?.id ?? null
  linkError.value = ''
  linkOpen.value = true
}
function startUnlink(master) {
  pageError.value = ''
  linkTarget.value = master
  linkError.value = ''
  unlinkOpen.value = true
}
const linkChoices = computed(() =>
  tugs.value.map((tug) => {
    const other = tug.tug_master && tug.tug_master.user_id !== linkTarget.value?.id
    return {
      tug,
      free: !other && tug.status !== 'INACTIVE',
      note: other
        ? t('tugMasters.link.taken', { name: tug.tug_master.name })
        : tug.id === linkTarget.value?.tugboat?.id
          ? t('tugMasters.link.current')
          : tug.status === 'INACTIVE'
            ? t('tugMasters.link.inactive')
            : t(`status.${tug.status}`),
    }
  }),
)
const chosen = computed(() => tugs.value.find((tug) => tug.id === chosenTug.value))

async function link(tugId) {
  const master = linkTarget.value
  linking.value = true
  linkError.value = ''
  try {
    const record = await tugMasters.setTugboat(master.id, tugId, master.version)
    linkOpen.value = false
    unlinkOpen.value = false
    toast.success(
      record.tugboat
        ? t('tugMasters.link.done', { name: record.name, tug: record.tugboat.name })
        : t('tugMasters.unlink.done', { name: record.name }),
    )
    keep()
  } catch (err) {
    refused(err, 'link')
  } finally {
    linking.value = false
  }
}

// ---- Activate / deactivate. Deactivating asks first: it also clears the tug link. ----
const confirmOpen = ref(false)
const target = ref(null)
const toggling = ref(null)

function toggle(master) {
  pageError.value = ''
  target.value = master
  if (master.is_active) confirmOpen.value = true
  else setActive(master)
}
async function setActive(master) {
  toggling.value = master.id
  try {
    const record = await tugMasters.setActive(master.id, !master.is_active, master.version)
    confirmOpen.value = false
    toast.success(
      t(record.is_active ? 'tugMasters.activated' : 'tugMasters.deactivated', {
        name: record.name,
      }),
    )
    keep()
  } catch (err) {
    refused(err, 'page')
  } finally {
    toggling.value = null
  }
}

function closeAll() {
  open.value = false
  linkOpen.value = false
  unlinkOpen.value = false
  confirmOpen.value = false
}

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

const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-46 Tug masters tab (FE-069): the accounts with their one tug. Add (with an optional free
     tug), Edit (name, phone), Link / Change tug, Unlink and Activate / Deactivate for the Tug
     Manager. The API never deletes an account: Figma's "Remove account" is Deactivate, which
     also frees the tug. -->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="type-body-l text-fg-muted">{{ t('tugMasters.intro') }}</p>
      <AtlButton v-if="canManage" :disabled="readOnly" @click="start(null)">
        <AppIcon name="plus" />
        {{ t('tugMasters.add') }}
      </AtlButton>
    </div>
    <p class="type-body-s text-fg-muted">{{ t('tugMasters.rule') }}</p>

    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>
    <AtlAlert v-else-if="pageError" tone="danger" live="assertive">{{ pageError }}</AtlAlert>

    <form class="flex flex-wrap items-start gap-3" role="search" @submit.prevent>
      <div class="w-[300px]">
        <AtlInput
          v-model="search"
          type="search"
          :label="t('tugMasters.filters.search')"
          :placeholder="t('tugMasters.filters.searchPlaceholder')"
        />
      </div>
      <div class="w-[220px]">
        <AtlField id="masters-link" :label="t('tugMasters.filters.link')">
          <AtlSelect
            id="masters-link"
            v-model="filters.link"
            :options="
              LINK_FILTERS.map((value) => ({
                value,
                label: t(`tugMasters.filters.links.${value || 'all'}`),
              }))
            "
          />
        </AtlField>
      </div>
      <div class="w-[200px]">
        <AtlField id="masters-status" :label="t('pilots.filters.status')">
          <AtlSelect
            id="masters-status"
            v-model="filters.status"
            :options="
              STATUS_FILTERS.map((value) => ({
                value,
                label: t(`pilots.filters.statuses.${value || 'all'}`),
              }))
            "
          />
        </AtlField>
      </div>
    </form>

    <section class="overflow-hidden rounded-control border border-edge bg-card">
      <header class="flex h-11 items-center justify-between gap-3 px-4">
        <h2 class="type-strong-m text-fg">{{ t('tugMasters.table.title') }}</h2>
        <p v-if="rows.length" class="type-caption text-fg-muted" aria-live="polite">
          {{ t('tugMasters.table.count', rows.length) }}
        </p>
      </header>
      <div v-if="isPending" class="border-t border-edge"><AtlLoadingState :rows="4" /></div>
      <div v-else-if="isError" class="border-t border-edge">
        <AtlErrorState
          :title="t('tugMasters.error')"
          :message="errorMessage(error, i18n)"
          retryable
          @retry="refetch()"
        />
      </div>
      <div v-else-if="!rows.length" class="border-t border-edge">
        <AtlEmptyState
          :title="t(filtered ? 'tugMasters.empty.filteredTitle' : 'tugMasters.empty.title')"
          :message="t(filtered ? 'tugMasters.empty.filteredBody' : 'tugMasters.empty.body')"
        >
          <AtlButton
            v-if="filtered"
            variant="secondary"
            :label="t('pilots.empty.clear')"
            @click="clearFilters"
          />
        </AtlEmptyState>
      </div>
      <div v-else class="overflow-x-auto" :class="{ 'opacity-60': isFetching }">
        <table class="w-full min-w-[980px] text-start">
          <thead class="border-y border-edge bg-subtle">
            <tr class="h-11">
              <th
                v-for="column in [
                  'name',
                  'phone',
                  'tug',
                  'link',
                  'status',
                  ...(canManage ? ['actions'] : []),
                ]"
                :key="column"
                scope="col"
                class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
              >
                {{ t(`tugMasters.table.${column}`) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="master in rows"
              :key="master.id"
              class="h-14 border-b border-edge last:border-0"
              :data-master="master.id"
            >
              <td class="px-4">
                <p class="type-strong-s whitespace-nowrap text-fg">{{ master.name }}</p>
                <p class="type-mono text-xs text-fg-muted">{{ master.username }}</p>
              </td>
              <td class="px-4 type-body-s text-fg">
                <span v-if="master.phone" dir="ltr" class="whitespace-nowrap">{{
                  master.phone
                }}</span>
                <span v-else class="text-fg-muted">—</span>
              </td>
              <td class="px-4 type-body-s whitespace-nowrap text-fg">
                <template v-if="master.tugboat">
                  {{ master.tugboat.name }}
                  <span class="block type-caption text-fg-muted">{{
                    t(`status.${master.tugboat.status}`)
                  }}</span>
                </template>
                <span v-else class="text-fg-muted">{{ t('tugMasters.table.noTug') }}</span>
              </td>
              <td class="px-4">
                <AtlStatusBadge :value="master.tugboat ? 'ASSIGNED' : 'UNASSIGNED'" />
              </td>
              <td class="px-4">
                <AtlStatusBadge :value="master.is_active ? 'ACTIVE' : 'INACTIVE'" />
              </td>
              <td v-if="canManage" class="px-4">
                <div class="flex flex-wrap items-center gap-2 py-2">
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly"
                    :aria-label="t('pilots.table.editRow', { name: master.name })"
                    @click="start(master)"
                  >
                    <AppIcon name="pencil" />
                    {{ t('pilots.table.edit') }}
                  </button>
                  <template v-if="master.is_active">
                    <button
                      type="button"
                      :class="rowButton"
                      :disabled="readOnly"
                      :aria-label="
                        t(master.tugboat ? 'tugMasters.link.changeRow' : 'tugMasters.link.row', {
                          name: master.name,
                        })
                      "
                      @click="startLink(master)"
                    >
                      <AppIcon name="key" />
                      {{ t(master.tugboat ? 'tugMasters.link.change' : 'tugMasters.link.open') }}
                    </button>
                    <button
                      v-if="master.tugboat"
                      type="button"
                      :class="rowButton"
                      :disabled="readOnly"
                      :aria-label="t('tugMasters.unlink.row', { name: master.name })"
                      @click="startUnlink(master)"
                    >
                      <AppIcon name="ban" />
                      {{ t('tugMasters.unlink.open') }}
                    </button>
                  </template>
                  <button
                    type="button"
                    :class="rowButton"
                    :disabled="readOnly || toggling === master.id"
                    :aria-label="
                      t(
                        master.is_active
                          ? 'pilots.table.deactivateRow'
                          : 'pilots.table.activateRow',
                        { name: master.name },
                      )
                    "
                    @click="toggle(master)"
                  >
                    <AppIcon :name="master.is_active ? 'ban' : 'check'" />
                    {{ t(master.is_active ? 'pilots.table.deactivate' : 'pilots.table.activate') }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Add / edit -->
    <AtlDialog
      v-model:visible="open"
      :title="editing ? t('tugMasters.form.editTitle') : t('tugMasters.form.newTitle')"
    >
      <form id="master-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <AtlAlert
          v-if="errorCount"
          tone="info"
          live="assertive"
          :title="t('form.invalid.title', errorCount)"
        >
          {{ t('form.invalid.body') }}
        </AtlAlert>
        <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
        <AtlInput
          id="master-name"
          v-model="form.name"
          :label="t('tugMasters.form.name')"
          :error="errors.name"
          maxlength="120"
          autocomplete="off"
        />
        <AtlInput
          id="master-username"
          v-model="form.username"
          :label="t('pilots.form.username')"
          :hint="editing ? t('pilots.form.usernameFixed') : t('tugMasters.form.usernameHint')"
          :error="errors.username"
          :disabled="!!editing"
          class="font-mono"
          maxlength="50"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
        />
        <AtlInput
          id="master-phone"
          v-model="form.phone"
          type="tel"
          :label="t('pilots.form.phone')"
          :hint="t('pilots.form.optional')"
          :error="errors.phone"
          maxlength="30"
          dir="ltr"
          autocomplete="off"
        />
        <AtlField
          v-if="!editing"
          id="master-tug"
          :label="t('tugMasters.form.tug')"
          :hint="t('tugMasters.form.tugHint')"
          :error="errors.tugboat_id"
        >
          <AtlSelect id="master-tug" v-model="form.tugboat_id" :options="newTugOptions" />
        </AtlField>
        <AtlAlert v-if="editing" tone="warning" :title="t('pilots.form.plansTitle')">
          {{ t('tugMasters.form.plansBody') }}
        </AtlAlert>
      </form>
      <template #footer>
        <AtlButton variant="secondary" :label="t('pilots.form.cancel')" @click="open = false" />
        <AtlButton type="submit" form="master-form" :loading="saving">
          <AppIcon :name="editing ? 'save' : 'plus'" />
          {{ editing ? t('tugMasters.form.save') : t('tugMasters.add') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- One-time password, shown once -->
    <AtlDialog :visible="!!created" :title="t('tugMasters.created.title')" :closable="false">
      <template v-if="created">
        <div class="flex flex-col border border-edge bg-subtle px-3 py-2.5 type-strong-m">
          <span>{{ created.name }} · {{ created.username }}</span>
          <span>{{ created.tugboat?.name ?? t('tugMasters.table.noTug') }}</span>
        </div>
        <p>
          {{ t('pilots.created.password') }}
          <code
            class="rounded-control bg-subtle px-1.5 py-0.5 font-mono type-strong-m"
            data-testid="one-time-password"
            >{{ created.one_time_password }}</code
          >
        </p>
        <p>{{ t('tugMasters.created.hint') }}</p>
      </template>
      <template #footer>
        <AtlButton :label="t('pilots.created.done')" @click="created = null" />
      </template>
    </AtlDialog>

    <!-- Link or change the tug -->
    <AtlDialog
      v-model:visible="linkOpen"
      :title="t(linkTarget?.tugboat ? 'tugMasters.link.changeTitle' : 'tugMasters.link.title')"
    >
      <p class="type-body-m text-fg">
        {{ t('tugMasters.link.body', { name: linkTarget?.name ?? '' }) }}
      </p>
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-2 type-strong-s text-fg">{{ t('tugMasters.link.legend') }}</legend>
        <label
          v-for="choice in linkChoices"
          :key="choice.tug.id"
          class="flex items-start gap-3 rounded-control border px-3 py-2.5"
          :class="
            !choice.free
              ? 'cursor-not-allowed border-edge bg-subtle opacity-70'
              : chosenTug === choice.tug.id
                ? 'cursor-pointer border-brand bg-subtle'
                : 'cursor-pointer border-edge-strong bg-card hover:bg-subtle'
          "
        >
          <input
            v-model="chosenTug"
            type="radio"
            name="link-tug"
            :value="choice.tug.id"
            :disabled="!choice.free"
            class="mt-1 accent-brand"
          />
          <span>
            <span class="block type-strong-s text-fg">{{ choice.tug.name }}</span>
            <span class="block type-caption text-fg-muted">{{ choice.note }}</span>
          </span>
        </label>
      </fieldset>
      <AtlAlert
        v-if="chosen && chosen.id !== linkTarget?.tugboat?.id"
        tone="info"
        :title="t('tugMasters.link.confirmTitle')"
      >
        {{
          t(linkTarget?.tugboat ? 'tugMasters.link.moveBody' : 'tugMasters.link.confirmBody', {
            name: linkTarget?.name ?? '',
            tug: chosen.name,
            from: linkTarget?.tugboat?.name ?? '',
          })
        }}
      </AtlAlert>
      <AtlAlert v-if="linkError" tone="danger" live="assertive">{{ linkError }}</AtlAlert>
      <template #footer>
        <AtlButton variant="secondary" :label="t('pilots.form.cancel')" @click="linkOpen = false" />
        <AtlButton
          :loading="linking"
          :disabled="!chosen || chosen.id === linkTarget?.tugboat?.id"
          @click="link(chosenTug)"
        >
          <AppIcon name="key" />
          {{ t('tugMasters.link.save') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- Unlink -->
    <AtlDialog
      v-model:visible="unlinkOpen"
      :title="t('tugMasters.unlink.title', { name: linkTarget?.name ?? '' })"
    >
      <p class="type-body-m text-fg">
        {{
          t('tugMasters.unlink.body', {
            name: linkTarget?.name ?? '',
            tug: linkTarget?.tugboat?.name ?? '',
          })
        }}
      </p>
      <AtlAlert tone="warning" :title="t('pilots.form.plansTitle')">
        {{ t('tugMasters.form.plansBody') }}
      </AtlAlert>
      <AtlAlert v-if="linkError" tone="danger" live="assertive">{{ linkError }}</AtlAlert>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('pilots.form.cancel')"
          @click="unlinkOpen = false"
        />
        <AtlButton variant="danger" :loading="linking" @click="link(null)">
          <AppIcon name="ban" />
          {{ t('tugMasters.unlink.save') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- Deactivate -->
    <AtlDialog
      v-model:visible="confirmOpen"
      :title="t('pilots.confirm.title', { name: target?.name ?? '' })"
    >
      <AtlAlert tone="warning" :title="t('pilots.confirm.impactTitle')">
        {{
          t(target?.tugboat ? 'tugMasters.confirm.impactLinked' : 'tugMasters.confirm.impact', {
            tug: target?.tugboat?.name ?? '',
          })
        }}
      </AtlAlert>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('pilots.confirm.cancel')"
          @click="confirmOpen = false"
        />
        <AtlButton :loading="toggling != null" @click="setActive(target)">
          <AppIcon name="ban" />
          {{ t('tugMasters.confirm.button') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('tugMasters.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
