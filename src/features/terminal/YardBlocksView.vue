<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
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
import { errorMessage } from '@/api/errors'
import { useToast } from '@/composables/useToast'
import {
  LIMITS,
  MAX_SLOTS,
  codeErrors,
  layoutErrors,
  layoutForm,
  occupancy,
  shrinks,
  slotsOf,
  yard,
} from './yard'
import { useYardForm } from './useYardForm'
import { useYardRules } from './useYardRules'

const props = defineProps({
  terminalId: { type: Number, required: true },
  zoneId: { type: Number, required: true },
  canManage: { type: Boolean, default: false },
})

const i18n = useI18n()
const { t } = i18n
const toast = useToast()
const queryClient = useQueryClient()
const { rulesOf, number } = useYardRules()

const zone = useQuery({
  queryKey: ['yard', props.terminalId, 'zone', props.zoneId],
  queryFn: () => yard.zone(props.terminalId, props.zoneId),
})
const blocks = useQuery({
  queryKey: ['yard', props.terminalId, 'blocks', props.zoneId],
  queryFn: () => yard.blocks(props.terminalId, props.zoneId),
})
const rows = computed(() => blocks.data.value ?? [])
const z = computed(() => zone.data.value)
const refresh = () => queryClient.invalidateQueries({ queryKey: ['yard', props.terminalId] })

const readOnly = ref(false)
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    await Promise.all([zone.refetch(), blocks.refetch()])
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

// ---- Add / rename ----
const blockDialog = useYardForm({
  initial: (block) => ({ code: block?.code ?? '' }),
  check: (form) => codeErrors(form.code),
  submit: (form, target) =>
    target
      ? yard.renameBlock(props.terminalId, target.id, {
          code: form.code.trim(),
          version: target.version,
        })
      : yard.createBlock(props.terminalId, props.zoneId, { code: form.code.trim() }),
  onSaved: async (record, target) => {
    toast.success(t('yard.blocks.saved', { code: record.code }))
    await refresh()
    // A new block has no slots: offer its size straight away.
    if (!target) pickSize(record)
  },
  conflict,
  readOnly,
})

// ---- Size (Figma "Generate slots in bulk") ----
const sizePanel = ref(null)
const size = useYardForm({
  initial: layoutForm,
  check: (form) => layoutErrors(form),
  submit: (form, target) =>
    yard.setLayout(props.terminalId, target.id, {
      bays: Number(form.bays),
      rows: Number(form.rows),
      tiers: Number(form.tiers),
      version: target.version,
    }),
  fields: ['bays', 'rows', 'tiers'],
  onSaved: (record) => {
    toast.success(t('yard.size.saved', { code: record.code, count: number(record.slots_count) }))
    size.start(record)
    refresh()
  },
  conflict,
  readOnly,
})
const sizeBlockId = computed({
  get: () => size.target.value?.id ?? '',
  set: (id) => {
    const block = rows.value.find((b) => b.id === id)
    if (block) size.start(block)
  },
})
const preview = computed(() => slotsOf(size.form))
const willShrink = computed(() => size.target.value && shrinks(size.target.value, size.form))
async function pickSize(block) {
  size.start(block)
  await nextTick()
  sizePanel.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  document.getElementById('size-bays')?.focus()
}
// Keep the panel on a block once they are loaded.
watch(
  rows,
  (list) => {
    if (!size.target.value && list.length) size.start(list[0])
    else if (size.target.value) {
      const fresh = list.find((b) => b.id === size.target.value.id)
      if (fresh && fresh.version !== size.target.value.version) size.target.value = fresh
    }
  },
  { immediate: true },
)

// ---- Delete ----
const removing = useYardForm({
  initial: () => ({}),
  submit: (_, target) => yard.deleteBlock(props.terminalId, target.id, target.version),
  onSaved: (_, target) => {
    toast.success(t('yard.blocks.deleted', { code: target.code }))
    if (size.target.value?.id === target.id) size.target.value = null
    refresh()
  },
  conflict,
  readOnly,
})

const range = (n) => (n ? `1 – ${n}` : '—')
const columns = computed(() => ['block', 'bays', 'rows', 'tiers', 'slots', 'actions'])
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
</script>

<!-- P-49 Blocks and slots (Figma "Blocks and slots", "Bulk slot creation"): a zone's blocks with
     their size, and the size panel. The API sizes a whole block as bays x rows x tiers (at most
     5000 slots): missing slots are added, extra ones removed, unless one of them is in use. -->
<template>
  <div class="flex flex-col gap-4">
    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>

    <div class="flex flex-wrap items-center justify-end gap-2">
      <AtlButton
        v-if="canManage"
        variant="secondary"
        :disabled="readOnly || !z"
        @click="blockDialog.start(null)"
      >
        <AppIcon name="plus" />
        {{ t('yard.blocks.add') }}
      </AtlButton>
      <RouterLink
        :to="{ name: 'terminal-yard', query: z ? { yard: z.container_yard_id } : {} }"
        class="inline-flex h-control items-center gap-2 rounded-control border border-edge-strong bg-card px-4 type-strong-m text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
      >
        <AppIcon name="arrowleft" class="rtl:rotate-180" />
        {{ t('yard.backToZones') }}
      </RouterLink>
    </div>

    <div v-if="zone.isPending.value" class="rounded-control border border-edge bg-card">
      <AtlLoadingState :rows="3" />
    </div>
    <div v-else-if="zone.isError.value" class="rounded-control border border-edge bg-card">
      <AtlErrorState
        :title="t('yard.blocks.zoneError')"
        :message="errorMessage(zone.error.value, i18n)"
        retryable
        @retry="zone.refetch()"
      />
    </div>
    <template v-else>
      <section class="rounded-control border border-edge bg-subtle p-4" data-zone-card>
        <h2 class="type-strong-m text-fg">
          {{ t('yard.blocks.zoneTitle', { code: z.code, type: z.zone_type.name }) }}
        </h2>
        <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-5">
          <div>
            <dt class="type-body-s text-fg-muted">{{ t('yard.yards.facts.slots') }}</dt>
            <dd class="type-strong-s text-fg">{{ number(z.capacity.slots) }}</dd>
          </div>
          <div>
            <dt class="type-body-s text-fg-muted">{{ t('yard.yards.facts.occupied') }}</dt>
            <dd class="type-strong-s text-fg">
              {{ number(z.capacity.occupied) }}
              <span v-if="occupancy(z.capacity) != null" class="type-body-s text-fg-muted">
                ({{ t('yard.percent', { value: occupancy(z.capacity) }) }})
              </span>
            </dd>
          </div>
          <div>
            <dt class="type-body-s text-fg-muted">{{ t('yard.yards.facts.blocked') }}</dt>
            <dd class="type-strong-s text-fg">{{ number(z.capacity.blocked) }}</dd>
          </div>
          <div>
            <dt class="type-body-s text-fg-muted">{{ t('yard.yards.facts.blocks') }}</dt>
            <dd class="type-strong-s text-fg">{{ z.blocks_count }}</dd>
          </div>
          <div v-if="z.zone_detail !== 'NONE'">
            <dt class="type-body-s text-fg-muted">{{ t('yard.zones.table.rules') }}</dt>
            <dd class="type-strong-s text-fg">{{ rulesOf(z) }}</dd>
          </div>
        </dl>
      </section>

      <section class="overflow-hidden rounded-control border border-edge bg-card">
        <header class="flex h-11 items-center justify-between px-4">
          <h2 class="type-strong-m text-fg">{{ t('yard.blocks.title', { code: z.code }) }}</h2>
          <span class="type-body-s text-fg-muted">{{ t('yard.blocks.count', rows.length) }}</span>
        </header>
        <div v-if="blocks.isPending.value" class="border-t border-edge">
          <AtlLoadingState :rows="4" />
        </div>
        <div v-else-if="blocks.isError.value" class="border-t border-edge">
          <AtlErrorState
            :title="t('yard.blocks.error')"
            :message="errorMessage(blocks.error.value, i18n)"
            retryable
            @retry="blocks.refetch()"
          />
        </div>
        <div v-else-if="!rows.length" class="border-t border-edge">
          <AtlEmptyState
            :title="t('yard.blocks.empty.title')"
            :message="t('yard.blocks.empty.body')"
          />
        </div>
        <div v-else class="overflow-x-auto" :class="{ 'opacity-60': blocks.isFetching.value }">
          <table class="w-full min-w-[820px] text-start">
            <thead class="border-y border-edge bg-subtle">
              <tr class="h-11">
                <th
                  v-for="column in columns"
                  :key="column"
                  scope="col"
                  class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
                >
                  {{ t(`yard.blocks.table.${column}`) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="block in rows"
                :key="block.id"
                class="h-12 border-b border-edge last:border-0"
                :data-block="block.code"
              >
                <td class="px-4 type-strong-s text-fg" dir="ltr">{{ block.code }}</td>
                <td class="px-4 type-body-s text-fg" dir="ltr">{{ range(block.bays) }}</td>
                <td class="px-4 type-body-s text-fg" dir="ltr">{{ range(block.rows) }}</td>
                <td class="px-4 type-body-s text-fg" dir="ltr">{{ range(block.tiers) }}</td>
                <td class="px-4 type-body-s text-fg">
                  <span v-if="block.slots_count">{{ number(block.slots_count) }}</span>
                  <span v-else class="text-warning-700">{{ t('yard.blocks.noSlots') }}</span>
                </td>
                <td class="px-4">
                  <div class="flex gap-2">
                    <template v-if="canManage">
                      <button
                        type="button"
                        :class="rowButton"
                        :disabled="readOnly"
                        :aria-label="t('yard.blocks.renameRow', { code: block.code })"
                        @click="blockDialog.start(block)"
                      >
                        <AppIcon name="pencil" />
                        {{ t('yard.blocks.rename') }}
                      </button>
                      <button
                        type="button"
                        :class="rowButton"
                        :disabled="readOnly"
                        :aria-label="t('yard.blocks.sizeRow', { code: block.code })"
                        @click="pickSize(block)"
                      >
                        <AppIcon name="layoutgrid" />
                        {{ t('yard.blocks.size') }}
                      </button>
                    </template>
                    <RouterLink
                      v-if="block.slots_count"
                      :to="{ name: 'terminal-yard', query: { block: block.id } }"
                      :class="rowButton"
                      :aria-label="t('yard.blocks.slotsRow', { code: block.code })"
                    >
                      <AppIcon name="eye" />
                      {{ t('yard.blocks.slots') }}
                    </RouterLink>
                    <button
                      v-if="canManage"
                      type="button"
                      :class="rowButton"
                      :disabled="readOnly"
                      :aria-label="t('yard.blocks.deleteRow', { code: block.code })"
                      @click="removing.start(block)"
                    >
                      <AppIcon name="trash" />
                      {{ t('yard.delete') }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section
        v-if="canManage && rows.length"
        ref="sizePanel"
        class="rounded-control border border-edge bg-subtle p-4"
        data-size-panel
      >
        <h2 class="type-strong-m text-fg">{{ t('yard.size.title') }}</h2>
        <p class="mt-1 type-body-s text-fg-muted">
          {{ t('yard.size.intro', { max: number(MAX_SLOTS) }) }}
        </p>
        <form
          id="size-form"
          class="mt-3 flex flex-col gap-3"
          novalidate
          @submit.prevent="size.save"
        >
          <AtlAlert v-if="size.formError.value" tone="danger" live="assertive">
            {{ size.formError.value }}
          </AtlAlert>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <AtlField id="size-block" :label="t('yard.size.block')">
              <AtlSelect
                id="size-block"
                v-model="sizeBlockId"
                :options="rows.map((b) => ({ value: b.id, label: b.code }))"
              />
            </AtlField>
            <AtlInput
              v-for="field in ['bays', 'rows', 'tiers']"
              :id="`size-${field}`"
              :key="field"
              v-model="size.form[field]"
              inputmode="numeric"
              dir="ltr"
              :label="t(`yard.size.${field}`, { max: LIMITS[field] })"
              :error="size.errors.value[field]"
            />
          </div>
          <AtlAlert
            v-if="preview && size.target.value"
            :tone="willShrink ? 'warning' : 'info'"
            :title="t('yard.size.preview')"
            data-size-preview
          >
            {{
              t('yard.size.result', {
                count: number(preview),
                code: size.target.value.code,
              })
            }}
            {{ willShrink ? t('yard.size.shrink') : t('yard.size.keep') }}
          </AtlAlert>
          <div class="flex justify-end">
            <AtlButton type="submit" :loading="size.saving.value" :disabled="readOnly">
              <AppIcon name="layoutgrid" />
              {{ t('yard.size.save') }}
            </AtlButton>
          </div>
        </form>
      </section>
    </template>

    <AtlDialog
      v-model:visible="blockDialog.open.value"
      :title="
        blockDialog.target.value
          ? t('yard.blocks.renameTitle', { code: blockDialog.target.value.code })
          : t('yard.blocks.add')
      "
    >
      <form
        id="block-form"
        class="flex flex-col gap-4"
        novalidate
        @submit.prevent="blockDialog.save"
      >
        <AtlAlert v-if="blockDialog.formError.value" tone="danger" live="assertive">
          {{ blockDialog.formError.value }}
        </AtlAlert>
        <AtlInput
          id="block-code"
          v-model="blockDialog.form.code"
          dir="ltr"
          :label="t('yard.blocks.form.code')"
          :hint="blockDialog.target.value ? '' : t('yard.blocks.form.hint')"
          :error="blockDialog.errors.value.code"
        />
      </form>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('pilots.form.cancel')"
          @click="blockDialog.open.value = false"
        />
        <AtlButton type="submit" form="block-form" :loading="blockDialog.saving.value">
          <AppIcon :name="blockDialog.target.value ? 'save' : 'plus'" />
          {{ t(blockDialog.target.value ? 'yard.blocks.save' : 'yard.blocks.add') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlDialog
      v-model:visible="removing.open.value"
      :title="t('yard.blocks.deleteTitle', { code: removing.target.value?.code ?? '' })"
    >
      <div class="flex flex-col gap-3">
        <AtlAlert v-if="removing.formError.value" tone="danger" live="assertive">
          {{ removing.formError.value }}
        </AtlAlert>
        <p class="type-body-m text-fg">
          {{
            t('yard.blocks.deleteBody', {
              count: number(removing.target.value?.slots_count ?? 0),
            })
          }}
        </p>
      </div>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('pilots.form.cancel')"
          @click="removing.open.value = false"
        />
        <AtlButton variant="danger" :loading="removing.saving.value" @click="removing.save">
          {{ t('yard.blocks.deleteConfirm') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('yard.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
