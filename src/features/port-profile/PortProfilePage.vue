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
import AtlField from '@/components/ui/AtlField.vue'
import AtlInput from '@/components/ui/AtlInput.vue'
import AtlStatusBadge from '@/components/ui/AtlStatusBadge.vue'
import { describedBy, inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import AtlPointsTable from '@/components/points/AtlPointsTable.vue'
import AtlMap from '@/components/map/AtlMap.vue'
import {
  CHANNELS_PATH,
  PROFILE_PATH,
  channelBody,
  channelErrors,
  channelForm,
  channelsApi,
  portProfileApi,
  profileBody,
  profileErrors,
  profileForm,
  sameJson,
  timeZones,
  waypointsBody,
} from './portProfile'

const i18n = useI18n()
const { t } = i18n
const queryClient = useQueryClient()

const profileQuery = useQuery({ queryKey: [PROFILE_PATH], queryFn: portProfileApi.get })
const channelsQuery = useQuery({ queryKey: [CHANNELS_PATH, 'list'], queryFn: channelsApi.list })

const isPending = computed(() => profileQuery.isPending.value || channelsQuery.isPending.value)
const loadError = computed(() => profileQuery.error.value ?? channelsQuery.error.value)
function retry() {
  profileQuery.refetch()
  channelsQuery.refetch()
}

const profile = computed(() => profileQuery.data.value)
const channels = computed(() => channelsQuery.data.value ?? [])

// The channel being edited: an id, or 'new' while a channel is being added.
const selectedId = ref(null)
const selected = computed(() => channels.value.find((c) => c.id === selectedId.value) ?? null)
const isNewChannel = computed(() => selectedId.value === 'new')
const hasChannelForm = computed(() => isNewChannel.value || !!selected.value)

const pForm = reactive(profileForm(null))
const cForm = reactive(channelForm(null))
const pErrors = ref({})
const cErrors = ref({})
const formError = ref('')
const saved = ref(false)
const saving = ref(false)
const toggling = ref(false)
// 423 LICENSE_READ_ONLY: the port licence is expired or suspended, so nothing can be changed.
const readOnly = ref(false)

const fillProfile = (record) => Object.assign(pForm, profileForm(record))
const fillChannel = (record) => Object.assign(cForm, channelForm(record))
function clearMessages() {
  pErrors.value = {}
  cErrors.value = {}
  formError.value = ''
}

watch(profile, (record) => record && fillProfile(record), { immediate: true })
watch(
  channels,
  (list) => {
    if (isNewChannel.value) return
    if (!list.some((c) => c.id === selectedId.value)) selectedId.value = list[0]?.id ?? null
    fillChannel(selected.value)
  },
  { immediate: true },
)

const profileChanged = computed(
  () => !!profile.value && !sameJson(pForm, profileForm(profile.value)),
)
const channelFields = (form) => {
  const { waypoints, ...fields } = form // eslint-disable-line no-unused-vars
  return fields
}
const channelChanged = computed(
  () =>
    isNewChannel.value ||
    (!!selected.value &&
      !sameJson(channelFields(cForm), channelFields(channelForm(selected.value)))),
)
const waypointsChanged = computed(
  () =>
    (isNewChannel.value && cForm.waypoints.length > 0) ||
    (!!selected.value && !sameJson(cForm.waypoints, channelForm(selected.value).waypoints)),
)
const dirty = computed(() => profileChanged.value || channelChanged.value || waypointsChanged.value)

function selectChannel(id) {
  if (id === selectedId.value) return
  selectedId.value = id
  fillChannel(id === 'new' ? null : selected.value)
  cErrors.value = {}
  saved.value = false
}

function discard() {
  fillProfile(profile.value)
  if (isNewChannel.value) selectedId.value = channels.value[0]?.id ?? null
  fillChannel(selected.value)
  clearMessages()
  saved.value = false
}

const translate = (found) =>
  Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]))
const errorCount = computed(
  () => Object.keys(pErrors.value).length + Object.keys(cErrors.value).length,
)

// 409: someone else saved first. Reload shows the server's latest profile and channels.
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    const [latestProfile] = await Promise.all([profileQuery.refetch(), channelsQuery.refetch()])
    fillProfile(latestProfile.data)
    fillChannel(selected.value)
    clearMessages()
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

function showError(err, section) {
  const error = toApiError(err)
  if (error.isConflict) conflict.value = true
  else if (error.code === 'LICENSE_READ_ONLY') readOnly.value = true
  else if (error.isValidation) {
    const found = fieldMessages(error, i18n)
    if (section === 'profile') pErrors.value = found
    else cErrors.value = found
    if (!Object.keys(found).length) formError.value = errorMessage(error, i18n)
  } else formError.value = errorMessage(error, i18n)
}

// Saves only what changed: the profile, then the channel's fields, then its waypoints (each
// write moves the channel's version, so the next one sends the new one).
async function save() {
  clearMessages()
  saved.value = false
  if (profileChanged.value) pErrors.value = translate(profileErrors(pForm))
  if (channelChanged.value || waypointsChanged.value)
    cErrors.value = translate(channelErrors(cForm))
  if (errorCount.value) return

  saving.value = true
  let section = 'profile'
  // Saving a record refills the form from it; a later failure puts the user's edits back.
  const draft = JSON.parse(JSON.stringify(cForm))
  try {
    if (profileChanged.value) {
      const record = await portProfileApi.update(
        profile.value.id,
        profileBody(pForm, profile.value.version),
      )
      queryClient.setQueryData([PROFILE_PATH], record)
      fillProfile(record)
    }
    section = 'channel'
    let channel = selected.value
    // Each channel write is kept at once, so a failed waypoint save never creates it twice.
    const keep = (record) => {
      channel = record
      selectedId.value = record.id
      queryClient.setQueryData([CHANNELS_PATH, 'list'], (list = []) =>
        list.some((c) => c.id === record.id)
          ? list.map((c) => (c.id === record.id ? record : c))
          : [...list, record].sort((a, b) => a.name.localeCompare(b.name)),
      )
    }
    // Bodies are read before the first write: keeping a record refills the form.
    const fields = channelBody(cForm)
    const waypoints = waypointsChanged.value ? waypointsBody(cForm) : null
    if (isNewChannel.value) keep(await channelsApi.create(fields))
    else if (channelChanged.value)
      keep(await channelsApi.update(channel.id, { ...fields, version: channel.version }))
    if (waypoints) keep(await channelsApi.replaceWaypoints(channel.id, waypoints, channel.version))
    if (channel) fillChannel(channel)
    saved.value = true
  } catch (err) {
    if (section === 'channel') Object.assign(cForm, draft)
    showError(err, section)
  } finally {
    saving.value = false
  }
}

async function toggleActive() {
  const channel = selected.value
  formError.value = ''
  toggling.value = true
  try {
    const record = await channelsApi.setActive(channel.id, !channel.is_active, channel.version)
    queryClient.setQueryData([CHANNELS_PATH, 'list'], (list = []) =>
      list.map((c) => (c.id === record.id ? record : c)),
    )
  } catch (err) {
    showError(err, 'channel')
  } finally {
    toggling.value = false
  }
}

// The map draws what the forms hold now: the port position and boundary, the other channels as
// saved, and the channel being edited with its numbered waypoints on top.
const mapShapes = computed(() => {
  const editing = isNewChannel.value ? 'new' : selectedId.value
  const others = channels.value
    .filter((c) => c.id !== editing)
    .map((c) => ({
      id: `channel-${c.id}`,
      kind: 'line',
      tone: c.is_active ? 'teal' : 'muted',
      name: c.name,
      points: channelForm(c).waypoints,
    }))
  return [
    {
      id: 'boundary',
      kind: 'area',
      tone: 'brand',
      name: t('portProfile.map.boundary'),
      points: pForm.boundary,
      numbered: true,
    },
    ...others,
    ...(hasChannelForm.value
      ? [
          {
            id: 'channel-edit',
            kind: 'line',
            tone: 'accent',
            name: cForm.name.trim() || t('portProfile.channel.newTab'),
            points: cForm.waypoints,
            numbered: true,
          },
        ]
      : []),
    {
      id: 'position',
      kind: 'marker',
      tone: 'brand',
      name: t('portProfile.map.position'),
      points: [{ latitude: pForm.latitude, longitude: pForm.longitude }],
    },
  ]
})

const zones = computed(() => timeZones(pForm.timezone))
const datum = computed(() => selected.value?.depth_datum || channels.value[0]?.depth_datum || '')
const selectClass = computed(() => [
  ...inputClasses({ invalid: !!pErrors.value.timezone }),
  'appearance-none pe-8',
])
const tabClass = (active) => [
  'inline-flex h-control-sm items-center gap-2 rounded-control border px-3 type-strong-s transition-colors',
  'focus-visible:shadow-focus focus-visible:outline-none',
  active
    ? 'border-brand bg-brand text-fg-inverse'
    : 'border-edge-strong bg-card text-fg hover:bg-subtle',
]
</script>

<!-- P-26 Port Profile & Navigation Channel (FE-047), Figma "P-26 / Port Profile & Navigation
     Channel": the port profile with its boundary, and each navigation channel with its ordered
     waypoints. Fields follow the API (decided 2026-12-04): time zone, position, depth datum,
     speed limit and waypoint labels are shown although Figma leaves them out. -->
<template>
  <div class="flex flex-col gap-3">
    <p class="type-body-l text-fg-muted">
      {{ t('portProfile.intro') }}
      <template v-if="profile">
        {{ t('portProfile.introZone', { zone: profile.timezone }) }}
        <template v-if="datum">· {{ t('portProfile.introDatum', { datum }) }}</template>
      </template>
    </p>

    <AtlLoadingState v-if="isPending" />
    <AtlErrorState
      v-else-if="loadError"
      :title="t('portProfile.loadError')"
      :message="errorMessage(loadError, i18n)"
      retryable
      @retry="retry"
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
      <AtlAlert v-else-if="saved" tone="success" :title="t('portProfile.saved.title')">
        {{ t('portProfile.saved.body') }}
      </AtlAlert>

      <!-- Port profile -->
      <section class="flex flex-col gap-4 rounded-control border border-edge bg-subtle p-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="type-strong-m text-fg">{{ t('portProfile.profile.title') }}</h2>
          <p class="type-caption text-fg-muted">
            {{
              t('portProfile.profile.codes', {
                port: profile.port_code ?? '—',
                governorate: profile.governorate_code,
              })
            }}
          </p>
        </div>
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <AtlInput
            id="port-name"
            v-model="pForm.name"
            :label="t('portProfile.profile.name')"
            :error="pErrors.name"
            :disabled="readOnly"
            maxlength="150"
            autocomplete="off"
          />
          <AtlField
            id="port-timezone"
            :label="t('portProfile.profile.timezone')"
            :error="pErrors.timezone"
          >
            <div class="relative">
              <select
                id="port-timezone"
                v-model="pForm.timezone"
                :class="selectClass"
                :disabled="readOnly"
                :aria-describedby="describedBy('port-timezone', { error: pErrors.timezone })"
              >
                <option v-for="zone in zones" :key="zone" :value="zone">{{ zone }}</option>
              </select>
              <AtlIcon
                name="chevron"
                :size="16"
                class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-fg-muted"
              />
            </div>
          </AtlField>
          <AtlInput
            id="port-latitude"
            v-model="pForm.latitude"
            :label="t('portProfile.profile.latitude')"
            :error="pErrors.latitude"
            :disabled="readOnly"
            inputmode="decimal"
            dir="ltr"
            autocomplete="off"
          />
          <AtlInput
            id="port-longitude"
            v-model="pForm.longitude"
            :label="t('portProfile.profile.longitude')"
            :error="pErrors.longitude"
            :disabled="readOnly"
            inputmode="decimal"
            dir="ltr"
            autocomplete="off"
          />
        </div>
        <AtlPointsTable
          v-model="pForm.boundary"
          name="boundary"
          :title="t('points.boundaryTitle', pForm.boundary.length)"
          :add-label="t('points.addPoint')"
          :empty-text="t('portProfile.boundary.empty')"
          :errors="pErrors"
          :list-error="pErrors.boundary || pErrors.boundary_coordinates"
          :disabled="readOnly"
        />
      </section>

      <!-- Map of the boundary and channels, view only -->
      <section class="flex flex-col gap-3 rounded-control border border-edge bg-subtle p-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="type-strong-m text-fg">{{ t('portProfile.map.title') }}</h2>
          <p class="type-caption text-fg-muted">{{ t('portProfile.map.hint') }}</p>
        </div>
        <AtlMap :shapes="mapShapes" :label="t('portProfile.map.title')" />
      </section>

      <!-- Navigation channels -->
      <section class="flex flex-col gap-4 rounded-control border border-edge bg-subtle p-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="type-strong-m text-fg">{{ t('portProfile.channel.title') }}</h2>
          <AtlButton
            v-if="channels.length && !isNewChannel"
            variant="secondary"
            :disabled="readOnly"
            @click="selectChannel('new')"
          >
            <AppIcon name="plus" />
            {{ t('portProfile.channel.add') }}
          </AtlButton>
        </div>

        <div
          v-if="channels.length > 1 || (channels.length && isNewChannel)"
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="t('portProfile.channel.pick')"
        >
          <button
            v-for="channel in channels"
            :key="channel.id"
            type="button"
            :class="tabClass(channel.id === selectedId)"
            :aria-pressed="channel.id === selectedId"
            @click="selectChannel(channel.id)"
          >
            {{ channel.name }}
            <span v-if="!channel.is_active" class="type-caption opacity-80"
              >· {{ t('status.INACTIVE') }}</span
            >
          </button>
          <button v-if="isNewChannel" type="button" :class="tabClass(true)" aria-pressed="true">
            {{ t('portProfile.channel.newTab') }}
          </button>
        </div>

        <AtlEmptyState
          v-if="!hasChannelForm"
          :title="t('portProfile.channel.emptyTitle')"
          :message="t('portProfile.channel.emptyBody')"
        >
          <AtlButton :disabled="readOnly" @click="selectChannel('new')">
            <AppIcon name="plus" />
            {{ t('portProfile.channel.add') }}
          </AtlButton>
        </AtlEmptyState>

        <template v-else>
          <div v-if="selected" class="flex flex-wrap items-center gap-3">
            <AtlStatusBadge :value="selected.is_active ? 'ACTIVE' : 'INACTIVE'" />
            <AtlButton
              size="sm"
              variant="secondary"
              :loading="toggling"
              :disabled="readOnly || dirty"
              @click="toggleActive"
            >
              <AppIcon :name="selected.is_active ? 'ban' : 'check'" />
              {{
                t(
                  selected.is_active
                    ? 'portProfile.channel.deactivate'
                    : 'portProfile.channel.activate',
                )
              }}
            </AtlButton>
            <p v-if="dirty && !readOnly" class="type-caption text-fg-muted">
              {{ t('portProfile.channel.saveFirst') }}
            </p>
          </div>
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
            <div class="xl:col-span-2">
              <AtlInput
                id="channel-name"
                v-model="cForm.name"
                :label="t('portProfile.channel.name')"
                :error="cErrors.name"
                :disabled="readOnly"
                maxlength="100"
                autocomplete="off"
              />
            </div>
            <AtlInput
              id="channel-depth"
              v-model="cForm.depth"
              :label="t('portProfile.channel.depth')"
              :error="cErrors.depth"
              :disabled="readOnly"
              inputmode="decimal"
              dir="ltr"
              autocomplete="off"
            />
            <AtlInput
              id="channel-width"
              v-model="cForm.width"
              :label="t('portProfile.channel.width')"
              :error="cErrors.width"
              :disabled="readOnly"
              inputmode="decimal"
              dir="ltr"
              autocomplete="off"
            />
            <AtlInput
              id="channel-datum"
              v-model="cForm.depth_datum"
              :label="t('portProfile.channel.datum')"
              :hint="t('portProfile.channel.datumHint')"
              :error="cErrors.depth_datum"
              :disabled="readOnly"
              maxlength="40"
              autocomplete="off"
            />
            <AtlInput
              id="channel-speed"
              v-model="cForm.speed_limit_knots"
              :label="t('portProfile.channel.speed')"
              :error="cErrors.speed_limit_knots"
              :disabled="readOnly"
              inputmode="decimal"
              dir="ltr"
              autocomplete="off"
            />
          </div>
          <AtlPointsTable
            v-model="cForm.waypoints"
            name="waypoints"
            with-label
            :title="t('portProfile.waypoints.title')"
            :add-label="t('portProfile.waypoints.add')"
            :empty-text="t('portProfile.waypoints.empty')"
            :errors="cErrors"
            :list-error="cErrors.waypoints"
            :disabled="readOnly"
          />
        </template>
      </section>

      <div class="flex flex-wrap justify-end gap-3">
        <AtlButton variant="secondary" :disabled="readOnly || saving || !dirty" @click="discard">
          <AppIcon name="x" />
          {{ t('portProfile.discard') }}
        </AtlButton>
        <AtlButton type="submit" :loading="saving" :disabled="readOnly || !dirty">
          <AppIcon name="save" />
          {{ t('portProfile.save') }}
        </AtlButton>
      </div>
    </form>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('portProfile.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </div>
</template>
