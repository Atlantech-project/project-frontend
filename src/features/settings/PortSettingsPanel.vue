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
import { describedBy, inputClasses } from '@/components/ui/inputClasses'
import { errorMessage, fieldMessages, toApiError } from '@/api/errors'
import {
  SETTINGS_PATH,
  changedSettings,
  keyLabel,
  limitsHint,
  portSettings,
  settingError,
  settingValue,
  settingsForm,
} from './settings'

const i18n = useI18n()
const { t, te } = i18n
const queryClient = useQueryClient()
const queryKey = [SETTINGS_PATH]

const {
  data: settings,
  isPending,
  isError,
  error: loadError,
  refetch,
} = useQuery({
  queryKey,
  queryFn: portSettings.list,
})

const form = ref({})
const errors = ref({})
const formError = ref('')
const saved = ref(0)
const saving = ref(false)
const readOnly = ref(false)

function fill(list) {
  form.value = settingsForm(list)
  errors.value = {}
  formError.value = ''
}
// Fill once the settings arrive; later fills happen after a save or a reload.
watch(
  settings,
  (list, before) => {
    if (list && !before) fill(list)
  },
  { immediate: true },
)

const changed = computed(() => changedSettings(settings.value, form.value))
// Shown on hover over Save and Discard while they are disabled.
const saveHint = computed(() => t(readOnly.value ? 'form.readOnly.title' : 'form.noChanges'))
const errorCount = computed(() => Object.keys(errors.value).length)

const label = (s) =>
  te(`settings.keys.${s.setting_key}.label`)
    ? t(`settings.keys.${s.setting_key}.label`)
    : keyLabel(s.setting_key)
const description = (s) =>
  te(`settings.keys.${s.setting_key}.description`)
    ? t(`settings.keys.${s.setting_key}.description`)
    : (s.description ?? '')
function hint(s) {
  const limits = limitsHint(s)
  return limits ? t(...limits) : ''
}
const inputId = (s) => `setting-${s.setting_key}`

function storeRecord(record) {
  queryClient.setQueryData(queryKey, (list) =>
    (list ?? []).map((s) => (s.setting_key === record.setting_key ? record : s)),
  )
}

// Saves the changed settings one by one, in list order, and stops at the first refusal so the
// user sees which value the server refused. The ones saved before it stay saved.
async function save() {
  formError.value = ''
  saved.value = 0
  const found = {}
  for (const s of changed.value) {
    const key = settingError(s, form.value[s.setting_key])
    if (key) found[s.setting_key] = t(key, { min: s.min, max: s.max })
  }
  errors.value = found
  if (errorCount.value) return
  const pending = changed.value
  const drafts = { ...form.value }
  saving.value = true
  let count = 0
  try {
    for (const s of pending) {
      const record = await portSettings.update(
        s.setting_key,
        settingValue(s, form.value[s.setting_key]),
        s.version,
      )
      storeRecord(record)
      count += 1
    }
    fill(queryClient.getQueryData(queryKey))
    saved.value = count
  } catch (err) {
    // Keep what the user typed for the settings that were not saved.
    form.value = { ...settingsForm(queryClient.getQueryData(queryKey)), ...drafts }
    showError(err, pending[count])
  } finally {
    saving.value = false
  }
}

function showError(err, setting) {
  const error = toApiError(err)
  if (error.isConflict) conflict.value = true
  else if (error.code === 'LICENSE_READ_ONLY') readOnly.value = true
  else if (error.isValidation && setting) {
    // The refusal is on `value`; its key may need the setting's limits (below_min, above_max).
    const key = error.fieldErrors.value?.[0]
    const message =
      key && te(key)
        ? t(key, { min: setting.min, max: setting.max })
        : Object.values(fieldMessages(error, i18n))[0]
    if (message) errors.value = { [setting.setting_key]: message }
    else formError.value = errorMessage(error, i18n)
  } else formError.value = errorMessage(error, i18n)
}

function discard() {
  fill(settings.value)
  saved.value = 0
}

// 409: someone else changed a setting first. Reload shows the latest values.
const conflict = ref(false)
const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    fill(await queryClient.fetchQuery({ queryKey, queryFn: portSettings.list, staleTime: 0 }))
    conflict.value = false
  } finally {
    reloading.value = false
  }
}

const textClass = (s) => inputClasses({ invalid: !!errors.value[s.setting_key] })
</script>

<!-- P-62 Settings tab (FE-051): every port setting the API lists, edited by its type. Figma's
     deviation thresholds and plan-notice schedule are left out until the API has them
     (decided 2026-12-04: follow the API). -->
<template>
  <AtlLoadingState v-if="isPending" />
  <AtlErrorState
    v-else-if="isError"
    :title="t('settings.loadError')"
    :message="errorMessage(loadError, i18n)"
    retryable
    @retry="refetch()"
  />
  <AtlEmptyState
    v-else-if="!settings.length"
    :title="t('settings.empty.title')"
    :message="t('settings.empty.body')"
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
      {{ t('settings.invalidBody') }}
    </AtlAlert>
    <AtlAlert v-else-if="formError" tone="danger" live="assertive">{{ formError }}</AtlAlert>
    <AtlAlert v-else-if="saved" tone="success" :title="t('settings.saved.title')">
      {{ t('settings.saved.body', saved) }}
    </AtlAlert>

    <section class="overflow-hidden rounded-control border border-edge bg-subtle">
      <header class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h2 class="type-strong-m text-fg">{{ t('settings.section') }}</h2>
        <p class="type-caption text-fg-muted">{{ t('settings.sectionHint') }}</p>
      </header>
      <div
        v-for="setting in settings"
        :key="setting.setting_key"
        class="grid grid-cols-1 gap-3 border-t border-edge bg-card px-4 py-4 md:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div class="flex flex-col gap-1">
          <label
            :for="inputId(setting)"
            class="type-strong-s text-fg"
            :title="setting.setting_key"
            >{{ label(setting) }}</label
          >
          <p class="type-body-s text-fg-muted">{{ description(setting) }}</p>
        </div>
        <div class="flex flex-col gap-1">
          <label
            v-if="setting.value_type === 'BOOL'"
            class="inline-flex h-control items-center gap-2 type-body-m text-fg"
          >
            <input
              :id="inputId(setting)"
              v-model="form[setting.setting_key]"
              type="checkbox"
              class="size-4 accent-brand"
              :disabled="readOnly"
            />
            {{ t(form[setting.setting_key] ? 'settings.on' : 'settings.off') }}
          </label>
          <textarea
            v-else-if="setting.value_type === 'JSON'"
            :id="inputId(setting)"
            v-model="form[setting.setting_key]"
            rows="5"
            dir="ltr"
            spellcheck="false"
            :class="[textClass(setting), 'h-auto py-2 font-mono']"
            :disabled="readOnly"
            :aria-invalid="!!errors[setting.setting_key] || undefined"
            :aria-describedby="
              describedBy(inputId(setting), {
                error: errors[setting.setting_key],
                hint: hint(setting),
              })
            "
          />
          <input
            v-else
            :id="inputId(setting)"
            v-model="form[setting.setting_key]"
            :inputmode="setting.value_type === 'STRING' ? 'text' : 'decimal'"
            dir="ltr"
            autocomplete="off"
            spellcheck="false"
            :class="textClass(setting)"
            :disabled="readOnly"
            :aria-invalid="!!errors[setting.setting_key] || undefined"
            :aria-describedby="
              describedBy(inputId(setting), {
                error: errors[setting.setting_key],
                hint: hint(setting),
              })
            "
          />
          <p
            v-if="errors[setting.setting_key]"
            :id="`${inputId(setting)}-error`"
            class="type-caption text-status-danger-fg"
          >
            {{ errors[setting.setting_key] }}
          </p>
          <p
            v-else-if="hint(setting)"
            :id="`${inputId(setting)}-hint`"
            class="type-caption text-fg-muted"
          >
            {{ hint(setting) }}
          </p>
        </div>
      </div>
    </section>

    <div class="flex flex-wrap items-center justify-end gap-3">
      <p v-if="changed.length && !readOnly" class="me-auto type-caption text-fg-muted">
        {{ t('settings.changed', changed.length) }}
      </p>
      <AtlButton
        variant="secondary"
        :disabled="!changed.length || saving"
        :disabled-hint="saveHint"
        @click="discard"
      >
        <AppIcon name="x" />
        {{ t('settings.discard') }}
      </AtlButton>
      <AtlButton
        type="submit"
        :loading="saving"
        :disabled="readOnly || !changed.length"
        :disabled-hint="saveHint"
      >
        <AppIcon name="save" />
        {{ t('settings.save') }}
      </AtlButton>
    </div>

    <AtlConflictDialog
      v-model:visible="conflict"
      :subject="t('settings.subject')"
      :reloading="reloading"
      @reload="reload"
    />
  </form>
</template>
