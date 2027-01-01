<script setup>
import { computed, ref, watch } from 'vue'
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
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage } from '@/api/errors'
import { useToast } from '@/composables/useToast'
import { stacksOf, yard } from './yard'
import { useYardForm } from './useYardForm'
import { useYardRules } from './useYardRules'

const props = defineProps({
  terminalId: { type: Number, required: true },
  blockId: { type: Number, required: true },
  canManage: { type: Boolean, default: false },
})

const i18n = useI18n()
const { t } = i18n
const toast = useToast()
const queryClient = useQueryClient()
const { number } = useYardRules()

const block = useQuery({
  queryKey: ['yard', props.terminalId, 'block', props.blockId],
  queryFn: () => yard.block(props.terminalId, props.blockId),
})
const slots = useQuery({
  queryKey: ['yard', props.terminalId, 'slots', props.blockId],
  queryFn: () => yard.slots(props.terminalId, props.blockId),
})
const b = computed(() => block.data.value)
const list = computed(() => slots.data.value ?? [])
const grid = computed(() => stacksOf(list.value))
const counts = computed(() => ({
  slots: list.value.length,
  occupied: list.value.filter((s) => s.occupied).length,
  blocked: list.value.filter((s) => s.status === 'BLOCKED').length,
}))

const readOnly = ref(false)
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    await slots.refetch()
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

// ---- One stack ----
const picked = ref(null) // { bay, row_no }
const open = ref(false)
const stack = computed(() =>
  picked.value ? grid.value.stack(picked.value.bay, picked.value.row_no) : null,
)
function pick(s) {
  picked.value = { bay: s.bay, row_no: s.row_no }
  action.formError.value = ''
  open.value = true
}

// target: { slot, status } for one slot, or { stack: true, status } for the whole stack.
const action = useYardForm({
  initial: () => ({}),
  submit: (_, target) =>
    target.slot
      ? yard.setSlot(props.terminalId, target.slot.id, {
          status: target.status,
          version: target.slot.version,
        })
      : yard.setStack(props.terminalId, props.blockId, {
          bay: picked.value.bay,
          row_no: picked.value.row_no,
          status: target.status,
        }),
  onSaved: async (_, target) => {
    toast.success(
      target.slot
        ? t(`yard.slots.slotDone.${target.status}`, { tier: target.slot.tier })
        : t(`yard.slots.stackDone.${target.status}`, {
            bay: picked.value.bay,
            row: picked.value.row_no,
          }),
    )
    queryClient.invalidateQueries({ queryKey: ['yard', props.terminalId] })
    await slots.refetch()
    open.value = true
  },
  conflict,
  readOnly,
})
function run(target) {
  action.start(target)
  action.save()
}
// The conflict dialog takes over from the stack dialog.
watch(conflict, (on) => on && (open.value = false))
const anyOccupied = computed(() => (stack.value?.occupied ?? 0) > 0)

const CELL = {
  ACTIVE: 'border-edge bg-card text-fg',
  PARTLY: 'border-status-warning-border bg-status-warning-bg text-status-warning-fg',
  BLOCKED: 'border-status-danger-border bg-status-danger-bg text-status-danger-fg',
}
const cellClass = (s) => [
  'flex h-9 w-12 items-center justify-center rounded-control border type-label-s transition-colors',
  'hover:border-brand focus-visible:shadow-focus focus-visible:outline-none',
  CELL[s.state],
  s.state === 'ACTIVE' && s.occupied ? 'bg-status-info-bg text-status-info-fg' : '',
]
const cellLabel = (s) =>
  t('yard.slots.cellLabel', {
    bay: s.bay,
    row: s.row_no,
    occupied: s.occupied,
    tiers: s.slots.length,
    state: t(`yard.slots.states.${s.state}`),
  })
</script>

<!-- P-49 Slots: a block seen from above, one cell per stack (bay x row) with how many of its
     tiers hold a container. A stack or a single slot can be blocked for placement; a slot that
     holds a container can't be (the API refuses it). -->
<template>
  <div class="flex flex-col gap-4">
    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>

    <div class="flex justify-end">
      <RouterLink
        :to="{ name: 'terminal-yard', query: b ? { zone: b.yard_zone_id } : {} }"
        class="inline-flex h-control items-center gap-2 rounded-control border border-edge-strong bg-card px-4 type-strong-m text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
      >
        <AppIcon name="arrowleft" class="rtl:rotate-180" />
        {{ t('yard.backToBlocks') }}
      </RouterLink>
    </div>

    <div
      v-if="block.isPending.value || slots.isPending.value"
      class="rounded-control border border-edge bg-card"
    >
      <AtlLoadingState :rows="5" />
    </div>
    <div
      v-else-if="block.isError.value || slots.isError.value"
      class="rounded-control border border-edge bg-card"
    >
      <AtlErrorState
        :title="t('yard.slots.error')"
        :message="errorMessage(block.error.value ?? slots.error.value, i18n)"
        retryable
        @retry="(block.refetch(), slots.refetch())"
      />
    </div>
    <template v-else>
      <section class="rounded-control border border-edge bg-subtle p-4" data-block-card>
        <h2 class="type-strong-m text-fg">
          {{ t('yard.slots.title', { code: b.code }) }}
        </h2>
        <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          <div>
            <dt class="type-body-s text-fg-muted">{{ t('yard.slots.size') }}</dt>
            <dd class="type-strong-s text-fg" dir="ltr">
              {{ b.bays }} × {{ b.rows }} × {{ b.tiers }}
            </dd>
          </div>
          <div v-for="fact in ['slots', 'occupied', 'blocked']" :key="fact">
            <dt class="type-body-s text-fg-muted">{{ t(`yard.yards.facts.${fact}`) }}</dt>
            <dd class="type-strong-s text-fg" :data-fact="fact">{{ number(counts[fact]) }}</dd>
          </div>
        </dl>
      </section>

      <section class="overflow-hidden rounded-control border border-edge bg-card">
        <header class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h2 class="type-strong-m text-fg">{{ t('yard.slots.mapTitle') }}</h2>
            <p class="type-body-s text-fg-muted">
              {{ t(canManage ? 'yard.slots.mapHint' : 'yard.slots.mapHintRead') }}
            </p>
          </div>
          <ul
            class="flex flex-wrap gap-3 type-body-s text-fg-muted"
            :aria-label="t('yard.slots.legend')"
          >
            <li class="flex items-center gap-1.5">
              <span class="size-3 rounded-sm border border-edge bg-card" />
              {{ t('yard.slots.legendFree') }}
            </li>
            <li class="flex items-center gap-1.5">
              <span class="size-3 rounded-sm border border-edge bg-status-info-bg" />
              {{ t('yard.slots.legendOccupied') }}
            </li>
            <li class="flex items-center gap-1.5">
              <span
                class="size-3 rounded-sm border border-status-warning-border bg-status-warning-bg"
              />
              {{ t('yard.slots.states.PARTLY') }}
            </li>
            <li class="flex items-center gap-1.5">
              <span
                class="size-3 rounded-sm border border-status-danger-border bg-status-danger-bg"
              />
              {{ t('yard.slots.states.BLOCKED') }}
            </li>
          </ul>
        </header>
        <div v-if="!list.length" class="border-t border-edge">
          <AtlEmptyState
            :title="t('yard.slots.empty.title')"
            :message="t('yard.slots.empty.body')"
          />
        </div>
        <div
          v-else
          class="overflow-x-auto border-t border-edge p-4"
          :class="{ 'opacity-60': slots.isFetching.value }"
        >
          <table class="atl-grid border-separate border-spacing-1" dir="ltr">
            <caption class="sr-only">
              {{
                t('yard.slots.mapTitle')
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col" class="px-1 type-label-s text-fg-muted">
                  {{ t('yard.slots.rowBay') }}
                </th>
                <th
                  v-for="bay in grid.bays"
                  :key="bay"
                  scope="col"
                  class="px-1 text-center type-label-s text-fg-muted"
                >
                  {{ bay }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in grid.rows" :key="row">
                <th scope="row" class="px-1 text-end type-label-s text-fg-muted">{{ row }}</th>
                <td v-for="bay in grid.bays" :key="bay">
                  <button
                    v-if="grid.stack(bay, row)"
                    type="button"
                    :class="cellClass(grid.stack(bay, row))"
                    :aria-label="cellLabel(grid.stack(bay, row))"
                    :data-stack="`${bay}-${row}`"
                    @click="pick(grid.stack(bay, row))"
                  >
                    {{ grid.stack(bay, row).occupied }}/{{ grid.stack(bay, row).slots.length }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <AtlDialog
      v-model:visible="open"
      :title="picked ? t('yard.slots.stackTitle', { bay: picked.bay, row: picked.row_no }) : ''"
    >
      <div v-if="stack" class="flex flex-col gap-3">
        <AtlAlert v-if="action.formError.value" tone="danger" live="assertive">
          {{ action.formError.value }}
        </AtlAlert>
        <table class="w-full text-start">
          <thead class="border-b border-edge">
            <tr class="h-9">
              <th scope="col" class="text-start type-strong-s text-fg">
                {{ t('yard.slots.tier') }}
              </th>
              <th scope="col" class="text-start type-strong-s text-fg">
                {{ t('yard.slots.status') }}
              </th>
              <th scope="col" class="text-start type-strong-s text-fg">
                {{ t('yard.slots.container') }}
              </th>
              <th v-if="canManage" scope="col">
                <span class="sr-only">{{ t('yard.zones.table.actions') }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="slot in [...stack.slots].reverse()"
              :key="slot.id"
              class="h-11 border-b border-edge last:border-0"
              :data-tier="slot.tier"
            >
              <td class="type-strong-s text-fg">{{ slot.tier }}</td>
              <td><AtlStatusBadge :value="slot.status" /></td>
              <td class="type-body-s" :class="slot.occupied ? 'text-fg' : 'text-fg-muted'">
                {{ slot.occupied ? t('yard.slots.occupied') : t('yard.slots.empty.slot') }}
              </td>
              <td v-if="canManage" class="text-end">
                <AtlButton
                  v-if="slot.status === 'ACTIVE'"
                  size="sm"
                  variant="secondary"
                  :disabled="readOnly || slot.occupied || action.saving.value"
                  :disabled-hint="slot.occupied ? t('yard.slots.occupiedHint') : ''"
                  @click="run({ slot, status: 'BLOCKED' })"
                >
                  {{ t('yard.slots.block') }}
                </AtlButton>
                <AtlButton
                  v-else
                  size="sm"
                  variant="secondary"
                  :disabled="readOnly || action.saving.value"
                  @click="run({ slot, status: 'ACTIVE' })"
                >
                  {{ t('yard.slots.unblock') }}
                </AtlButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <template #footer>
        <AtlButton variant="secondary" :label="t('yard.close')" @click="open = false" />
        <template v-if="canManage && stack">
          <AtlButton
            v-if="stack.blocked"
            variant="secondary"
            :loading="action.saving.value && !action.target.value?.slot"
            :disabled="readOnly"
            @click="run({ stack: true, status: 'ACTIVE' })"
          >
            {{ t('yard.slots.unblockStack') }}
          </AtlButton>
          <AtlButton
            v-if="stack.state !== 'BLOCKED'"
            variant="danger"
            :loading="action.saving.value && !action.target.value?.slot"
            :disabled="readOnly || anyOccupied"
            :disabled-hint="anyOccupied ? t('yard.slots.stackOccupiedHint') : ''"
            @click="run({ stack: true, status: 'BLOCKED' })"
          >
            <AppIcon name="ban" />
            {{ t('yard.slots.blockStack') }}
          </AtlButton>
        </template>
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
