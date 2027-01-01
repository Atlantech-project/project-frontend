<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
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
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { errorMessage } from '@/api/errors'
import { useToast } from '@/composables/useToast'
import {
  FACILITY_STATUSES,
  OOG_LIMITS,
  occupancy,
  yard,
  yardBody,
  yardErrors,
  yardForm,
  yardTotals,
  zoneBody,
  zoneErrors,
  zoneForm,
} from './yard'
import { useYardRules } from './useYardRules'
import { useYardForm } from './useYardForm'

const props = defineProps({
  terminalId: { type: Number, required: true },
  yardId: { type: Number, default: null },
  canManage: { type: Boolean, default: false },
})

const i18n = useI18n()
const { t } = i18n
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const { rulesOf, number } = useYardRules()

const yardsKey = computed(() => ['yard', props.terminalId, 'yards'])
const yards = useQuery({ queryKey: yardsKey, queryFn: () => yard.yards(props.terminalId) })
const { data: zoneTypes } = useQuery({ queryKey: ['/yard-zone-types'], queryFn: yard.zoneTypes })
const { data: imdgClasses } = useQuery({ queryKey: ['/imdg-classes'], queryFn: yard.imdgClasses })

const yardList = computed(() => yards.data.value ?? [])
const current = computed(
  () => yardList.value.find((y) => y.id === props.yardId) ?? yardList.value[0] ?? null,
)
const zonesKey = computed(() => ['yard', props.terminalId, 'zones', current.value?.id])
const zones = useQuery({
  queryKey: zonesKey,
  queryFn: () => yard.zones(props.terminalId, current.value.id),
  enabled: computed(() => current.value != null),
})
const zoneRows = computed(() => zones.data.value ?? [])
const totals = computed(() => yardTotals(zoneRows.value))

function chooseYard(id) {
  router.replace({ name: 'terminal-yard', query: id ? { yard: id } : {} })
}

const readOnly = ref(false)
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    await Promise.all([yards.refetch(), zones.refetch()])
    conflict.value = false
  } finally {
    reloading.value = false
  }
}
const refresh = () => queryClient.invalidateQueries({ queryKey: ['yard', props.terminalId] })

// ---- Yard ----
const yardDialog = useYardForm({
  initial: yardForm,
  check: (form) => yardErrors(form),
  submit: (form, target) =>
    target
      ? yard.updateYard(props.terminalId, target.id, { ...yardBody(form), version: target.version })
      : yard.createYard(props.terminalId, yardBody(form)),
  onSaved: async (record) => {
    toast.success(t('yard.yards.saved', { name: record.name }))
    await refresh()
    chooseYard(record.id)
  },
  conflict,
  readOnly,
})
const statusOptions = computed(() =>
  FACILITY_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })),
)

// ---- Zone ----
const typeById = computed(() => Object.fromEntries((zoneTypes.value ?? []).map((z) => [z.id, z])))
const zoneDialog = useYardForm({
  initial: zoneForm,
  check: (form, target) => zoneErrors(form, kindOf(form, target), { isNew: !target }),
  submit: (form, target) => {
    const kind = kindOf(form, target)
    return target
      ? yard.updateZone(props.terminalId, target.id, {
          ...zoneBody(form, kind, { isNew: false }),
          version: target.version,
        })
      : yard.createZone(props.terminalId, current.value.id, zoneBody(form, kind))
  },
  onSaved: (record) => {
    toast.success(t('yard.zones.saved', { code: record.code }))
    refresh()
  },
  conflict,
  readOnly,
})
function kindOf(form, target) {
  return target
    ? target.zone_detail
    : (typeById.value[form.yard_zone_type_id]?.zone_detail ?? 'NONE')
}
const zoneKind = computed(() => kindOf(zoneDialog.form, zoneDialog.target.value))
// A new zone type empties the detail of the old one.
watch(
  () => zoneDialog.form.yard_zone_type_id,
  () => (zoneDialog.errors.value = {}),
)
function toggleClass(code) {
  const list = zoneDialog.form.imdg_classes
  const i = list.indexOf(code)
  if (i === -1) list.push(code)
  else list.splice(i, 1)
}

const removing = useYardForm({
  initial: () => ({}),
  submit: (_, target) => yard.deleteZone(props.terminalId, target.id, target.version),
  onSaved: (_, target) => {
    toast.success(t('yard.zones.deleted', { code: target.code }))
    refresh()
  },
  conflict,
  readOnly,
})

const columns = computed(() => [
  'zone',
  'type',
  'slots',
  'occupancy',
  'blocked',
  'blocks',
  'rules',
  'actions',
])
const rowButton =
  'inline-flex h-7 items-center gap-1.5 rounded-control border border-edge-strong bg-card px-3 type-label-s whitespace-nowrap text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50'
const percent = (capacity) => {
  const p = occupancy(capacity)
  return p == null ? '—' : t('yard.percent', { value: p })
}
</script>

<!-- P-49 Overview (Figma "Overview", "No zones defined", "Add zone: *", "Zone rules: *"): the
     yard and its zones. The API counts capacity in slots (not TEU) from the blocks; a terminal
     can have several yards, picked above the card. -->
<template>
  <div class="flex flex-col gap-4">
    <AtlAlert v-if="readOnly" tone="danger" :title="t('form.readOnly.title')">
      {{ t('form.readOnly.body') }}
    </AtlAlert>

    <div v-if="yards.isPending.value" class="rounded-control border border-edge bg-card">
      <AtlLoadingState :rows="4" />
    </div>
    <div v-else-if="yards.isError.value" class="rounded-control border border-edge bg-card">
      <AtlErrorState
        :title="t('yard.error')"
        :message="errorMessage(yards.error.value, i18n)"
        retryable
        @retry="yards.refetch()"
      />
    </div>
    <div v-else-if="!current" class="rounded-control border border-edge bg-card">
      <AtlEmptyState :title="t('yard.yards.empty.title')" :message="t('yard.yards.empty.body')">
        <AtlButton v-if="canManage" :disabled="readOnly" @click="yardDialog.start(null)">
          <AppIcon name="plus" />
          {{ t('yard.yards.add') }}
        </AtlButton>
      </AtlEmptyState>
    </div>

    <template v-else>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <AtlField v-if="yardList.length > 1" id="yard-pick" :label="t('yard.yards.pick')">
          <AtlSelect
            id="yard-pick"
            class="w-72"
            :model-value="current.id"
            :options="yardList.map((y) => ({ value: y.id, label: `${y.code} · ${y.name}` }))"
            @update:model-value="chooseYard"
          />
        </AtlField>
        <span v-else />
        <div v-if="canManage" class="flex flex-wrap gap-2">
          <AtlButton variant="secondary" :disabled="readOnly" @click="yardDialog.start(null)">
            <AppIcon name="plus" />
            {{ t('yard.yards.add') }}
          </AtlButton>
          <AtlButton :disabled="readOnly" @click="zoneDialog.start(null)">
            <AppIcon name="plus" />
            {{ t('yard.zones.add') }}
          </AtlButton>
        </div>
      </div>

      <section class="rounded-control border border-edge bg-subtle p-4" data-yard-card>
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-center gap-3">
            <h2 class="type-strong-m text-fg">
              {{ t('yard.yards.card', { code: current.code, name: current.name }) }}
            </h2>
            <AtlStatusBadge :value="current.status" />
          </div>
          <button
            v-if="canManage"
            type="button"
            :class="rowButton"
            :disabled="readOnly"
            @click="yardDialog.start(current)"
          >
            <AppIcon name="pencil" />
            {{ t('yard.yards.edit') }}
          </button>
        </div>
        <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-6">
          <div
            v-for="fact in ['slots', 'occupied', 'blocked', 'blocks', 'area', 'load']"
            :key="fact"
          >
            <dt class="type-body-s text-fg-muted">{{ t(`yard.yards.facts.${fact}`) }}</dt>
            <dd class="type-strong-s text-fg" :data-fact="fact">
              <template v-if="fact === 'area'">
                {{
                  current.area == null
                    ? t('yard.notSet')
                    : t('yard.squareMetres', { value: number(current.area) })
                }}
              </template>
              <template v-else-if="fact === 'load'">
                {{
                  current.max_floor_load == null
                    ? t('yard.notSet')
                    : t('yard.tonnesPerSquareMetre', { value: number(current.max_floor_load) })
                }}
              </template>
              <template v-else-if="fact === 'occupied'">
                {{ number(totals.occupied) }}
                <span class="type-body-s text-fg-muted">({{ percent(totals) }})</span>
              </template>
              <template v-else>{{ number(totals[fact]) }}</template>
            </dd>
          </div>
        </dl>
      </section>

      <section class="overflow-hidden rounded-control border border-edge bg-card">
        <header class="flex h-11 items-center justify-between px-4">
          <h2 class="type-strong-m text-fg">{{ t('yard.zones.title') }}</h2>
          <span class="type-body-s text-fg-muted">
            {{ t('yard.zones.count', zoneRows.length) }}
          </span>
        </header>
        <div v-if="zones.isPending.value" class="border-t border-edge">
          <AtlLoadingState :rows="5" />
        </div>
        <div v-else-if="zones.isError.value" class="border-t border-edge">
          <AtlErrorState
            :title="t('yard.zones.error')"
            :message="errorMessage(zones.error.value, i18n)"
            retryable
            @retry="zones.refetch()"
          />
        </div>
        <div v-else-if="!zoneRows.length" class="border-t border-edge">
          <AtlEmptyState
            :title="t('yard.zones.empty.title')"
            :message="t('yard.zones.empty.body')"
          />
        </div>
        <div v-else class="overflow-x-auto" :class="{ 'opacity-60': zones.isFetching.value }">
          <table class="w-full min-w-[980px] text-start">
            <thead class="border-y border-edge bg-subtle">
              <tr class="h-11">
                <th
                  v-for="column in columns"
                  :key="column"
                  scope="col"
                  class="px-4 text-start type-strong-s whitespace-nowrap text-fg"
                >
                  {{ t(`yard.zones.table.${column}`) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="zone in zoneRows"
                :key="zone.id"
                class="h-12 border-b border-edge last:border-0"
                :data-zone="zone.code"
              >
                <td class="px-4 type-strong-s text-fg" dir="ltr">{{ zone.code }}</td>
                <td class="px-4 type-body-s text-fg">{{ zone.zone_type.name }}</td>
                <td class="px-4 type-body-s text-fg">{{ number(zone.capacity.slots) }}</td>
                <td class="px-4 type-body-s text-fg">{{ percent(zone.capacity) }}</td>
                <td
                  class="px-4 type-body-s"
                  :class="zone.capacity.blocked ? 'text-danger-700' : 'text-fg-muted'"
                >
                  {{ number(zone.capacity.blocked) }}
                </td>
                <td class="px-4 type-body-s text-fg">{{ zone.blocks_count }}</td>
                <td class="px-4 type-body-s text-fg">{{ rulesOf(zone) }}</td>
                <td class="px-4">
                  <div class="flex gap-2">
                    <button
                      v-if="canManage"
                      type="button"
                      :class="rowButton"
                      :disabled="readOnly"
                      :aria-label="t('yard.zones.editRow', { code: zone.code })"
                      @click="zoneDialog.start(zone)"
                    >
                      <AppIcon name="pencil" />
                      {{ t('yard.edit') }}
                    </button>
                    <RouterLink
                      :to="{ name: 'terminal-yard', query: { zone: zone.id } }"
                      :class="rowButton"
                      :aria-label="t('yard.zones.blocksRow', { code: zone.code })"
                    >
                      <AppIcon name="eye" />
                      {{ t('yard.zones.blocks') }}
                    </RouterLink>
                    <button
                      v-if="canManage && !zone.blocks_count"
                      type="button"
                      :class="rowButton"
                      :disabled="readOnly"
                      :aria-label="t('yard.zones.deleteRow', { code: zone.code })"
                      @click="removing.start(zone)"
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
    </template>

    <!-- Yard -->
    <AtlDialog
      v-model:visible="yardDialog.open.value"
      :title="
        yardDialog.target.value
          ? t('yard.yards.editTitle', { code: yardDialog.target.value.code })
          : t('yard.yards.add')
      "
    >
      <form id="yard-form" class="flex flex-col gap-4" novalidate @submit.prevent="yardDialog.save">
        <AtlAlert
          v-if="yardDialog.errorCount.value"
          tone="info"
          live="assertive"
          :title="t('form.invalid.title', yardDialog.errorCount.value)"
        >
          {{ t('form.invalid.body') }}
        </AtlAlert>
        <AtlAlert v-else-if="yardDialog.formError.value" tone="danger" live="assertive">
          {{ yardDialog.formError.value }}
        </AtlAlert>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AtlInput
            id="yard-code"
            v-model="yardDialog.form.code"
            dir="ltr"
            :label="t('yard.yards.form.code')"
            :error="yardDialog.errors.value.code"
          />
          <AtlInput
            id="yard-name"
            v-model="yardDialog.form.name"
            :label="t('yard.yards.form.name')"
            :error="yardDialog.errors.value.name"
          />
          <AtlInput
            id="yard-area"
            v-model="yardDialog.form.area"
            inputmode="decimal"
            dir="ltr"
            :label="t('yard.yards.form.area')"
            :hint="t('yard.optional')"
            :error="yardDialog.errors.value.area"
          />
          <AtlInput
            id="yard-load"
            v-model="yardDialog.form.max_floor_load"
            inputmode="decimal"
            dir="ltr"
            :label="t('yard.yards.form.load')"
            :hint="t('yard.optional')"
            :error="yardDialog.errors.value.max_floor_load"
          />
          <AtlInput
            id="yard-latitude"
            v-model="yardDialog.form.latitude"
            inputmode="decimal"
            dir="ltr"
            :label="t('yard.yards.form.latitude')"
            :hint="t('yard.optional')"
            :error="yardDialog.errors.value.latitude"
          />
          <AtlInput
            id="yard-longitude"
            v-model="yardDialog.form.longitude"
            inputmode="decimal"
            dir="ltr"
            :label="t('yard.yards.form.longitude')"
            :hint="t('yard.optional')"
            :error="yardDialog.errors.value.longitude"
          />
          <AtlField
            id="yard-status"
            :label="t('yard.yards.form.status')"
            :hint="t('yard.yards.form.statusHint')"
          >
            <AtlSelect id="yard-status" v-model="yardDialog.form.status" :options="statusOptions" />
          </AtlField>
        </div>
      </form>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('pilots.form.cancel')"
          @click="yardDialog.open.value = false"
        />
        <AtlButton type="submit" form="yard-form" :loading="yardDialog.saving.value">
          <AppIcon name="save" />
          {{ t('yard.yards.save') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- Zone -->
    <AtlDialog
      v-model:visible="zoneDialog.open.value"
      wide
      :title="
        zoneDialog.target.value
          ? t('yard.zones.editTitle', { code: zoneDialog.target.value.code })
          : t('yard.zones.add')
      "
    >
      <form id="zone-form" class="flex flex-col gap-4" novalidate @submit.prevent="zoneDialog.save">
        <AtlAlert
          v-if="zoneDialog.errorCount.value"
          tone="info"
          live="assertive"
          :title="t('form.invalid.title', zoneDialog.errorCount.value)"
        >
          {{ t('form.invalid.body') }}
        </AtlAlert>
        <AtlAlert v-else-if="zoneDialog.formError.value" tone="danger" live="assertive">
          {{ zoneDialog.formError.value }}
        </AtlAlert>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AtlInput
            id="zone-code"
            v-model="zoneDialog.form.code"
            dir="ltr"
            :label="t('yard.zones.form.code')"
            :error="zoneDialog.errors.value.code"
          />
          <AtlField
            v-if="!zoneDialog.target.value"
            id="zone-type"
            :label="t('yard.zones.form.type')"
            :error="zoneDialog.errors.value.yard_zone_type_id"
          >
            <AtlSelect
              id="zone-type"
              v-model="zoneDialog.form.yard_zone_type_id"
              :options="(zoneTypes ?? []).map((z) => ({ value: z.id, label: z.name }))"
              :placeholder="t('yard.zones.form.typePlaceholder')"
              :invalid="!!zoneDialog.errors.value.yard_zone_type_id"
            />
          </AtlField>
          <div v-else class="flex flex-col gap-1">
            <span class="type-strong-s text-fg">{{ t('yard.zones.form.type') }}</span>
            <span class="type-body-m text-fg">{{ zoneDialog.target.value.zone_type.name }}</span>
            <span class="type-body-s text-fg-muted">{{ t('yard.zones.form.typeFixed') }}</span>
          </div>
        </div>

        <fieldset
          v-if="zoneKind === 'REEFER'"
          class="flex flex-col gap-3 rounded-control border border-edge bg-subtle p-4"
        >
          <legend class="px-1 type-strong-s text-fg">{{ t('yard.zones.rules.REEFER') }}</legend>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <AtlInput
              id="zone-plugs"
              v-model="zoneDialog.form.total_power_plugs"
              inputmode="numeric"
              dir="ltr"
              :label="t('yard.zones.form.plugs')"
              :error="zoneDialog.errors.value.total_power_plugs"
            />
            <AtlInput
              id="zone-power"
              v-model="zoneDialog.form.power_type"
              dir="auto"
              :label="t('yard.zones.form.power')"
              :hint="t('yard.zones.form.powerHint')"
              :error="zoneDialog.errors.value.power_type"
            />
          </div>
        </fieldset>

        <fieldset
          v-if="zoneKind === 'DANGEROUS_GOODS'"
          class="flex flex-col gap-3 rounded-control border border-edge bg-subtle p-4"
        >
          <legend class="px-1 type-strong-s text-fg">
            {{ t('yard.zones.rules.DANGEROUS_GOODS') }}
          </legend>
          <p class="type-body-s text-fg-muted">{{ t('yard.zones.form.imdgHint') }}</p>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label
              v-for="c in imdgClasses ?? []"
              :key="c.code"
              class="flex cursor-pointer items-center gap-2 rounded-control border px-3 py-2 type-body-s text-fg transition-colors"
              :class="
                zoneDialog.form.imdg_classes.includes(c.code)
                  ? 'border-brand-secondary bg-brand-tint'
                  : 'border-edge bg-card hover:border-edge-strong'
              "
            >
              <input
                type="checkbox"
                class="shrink-0"
                :value="c.code"
                :checked="zoneDialog.form.imdg_classes.includes(c.code)"
                :data-imdg="c.code"
                @change="toggleClass(c.code)"
              />
              <bdi dir="ltr" class="w-7 shrink-0 type-strong-s tabular-nums">{{ c.code }}</bdi>
              <span class="min-w-0 flex-1">{{ c.name }}</span>
            </label>
          </div>
          <p
            v-if="zoneDialog.errors.value.imdg_classes"
            class="type-body-s text-danger-700"
            role="alert"
          >
            {{ zoneDialog.errors.value.imdg_classes }}
          </p>
        </fieldset>

        <fieldset
          v-if="zoneKind === 'OOG'"
          class="flex flex-col gap-3 rounded-control border border-edge bg-subtle p-4"
        >
          <legend class="px-1 type-strong-s text-fg">{{ t('yard.zones.rules.OOG') }}</legend>
          <p class="type-body-s text-fg-muted">{{ t('yard.zones.form.oogHint') }}</p>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <AtlInput
              v-for="[field] in OOG_LIMITS"
              :id="`zone-${field}`"
              :key="field"
              v-model="zoneDialog.form[field]"
              inputmode="decimal"
              dir="ltr"
              :label="t(`yard.zones.form.${field}`)"
              :error="zoneDialog.errors.value[field]"
            />
          </div>
        </fieldset>
      </form>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('pilots.form.cancel')"
          @click="zoneDialog.open.value = false"
        />
        <AtlButton type="submit" form="zone-form" :loading="zoneDialog.saving.value">
          <AppIcon name="save" />
          {{ t('yard.zones.save') }}
        </AtlButton>
      </template>
    </AtlDialog>

    <!-- Delete zone -->
    <AtlDialog
      v-model:visible="removing.open.value"
      :title="t('yard.zones.deleteTitle', { code: removing.target.value?.code ?? '' })"
    >
      <div class="flex flex-col gap-3">
        <AtlAlert v-if="removing.formError.value" tone="danger" live="assertive">
          {{ removing.formError.value }}
        </AtlAlert>
        <p class="type-body-m text-fg">{{ t('yard.zones.deleteBody') }}</p>
      </div>
      <template #footer>
        <AtlButton
          variant="secondary"
          :label="t('pilots.form.cancel')"
          @click="removing.open.value = false"
        />
        <AtlButton variant="danger" :loading="removing.saving.value" @click="removing.save">
          {{ t('yard.zones.deleteConfirm') }}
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
