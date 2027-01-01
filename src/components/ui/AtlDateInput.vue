<script setup>
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '@/components/AppIcon.vue'
import AtlField from './AtlField.vue'
import { describedBy, inputClasses } from './inputClasses'
import {
  addDays,
  addMonths,
  dayKey,
  monthGrid,
  nowTime,
  outOfRange,
  parseDay,
  parseTime,
  sameDay,
  timeKey,
  today,
  weekday,
} from './dateParts'

const props = defineProps({
  /** date ('YYYY-MM-DD'), datetime ('YYYY-MM-DDTHH:mm') or time ('HH:mm') */
  mode: {
    type: String,
    default: 'date',
    validator: (v) => ['date', 'datetime', 'time'].includes(v),
  },
  label: { type: String, default: '' },
  hint: { type: String, default: '' },
  error: { type: String, default: '' },
  id: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  /** First and last day that can be picked, as a day or a date and time */
  min: { type: String, default: '' },
  max: { type: String, default: '' },
  placeholder: { type: String, default: '' },
})

const model = defineModel({ type: String, default: '' })
const { t, locale } = useI18n()
const autoId = useId()
const inputId = computed(() => props.id || autoId)
const panelId = computed(() => `${inputId.value}-panel`)

const hasDate = computed(() => props.mode !== 'time')
const hasTime = computed(() => props.mode !== 'date')
const intlLocale = computed(() => (locale.value === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'))
const rtl = computed(() => locale.value === 'ar')
// Weeks start on Saturday in Arabic (Egypt) and on Monday in English.
const weekStart = computed(() => (rtl.value ? 6 : 1))

const picked = computed(() => parseDay(model.value))
const pickedTime = computed(() => parseTime(model.value))

const asDate = ({ y, m, d }) => new Date(Date.UTC(y, m, d))
const fmt = (options) => new Intl.DateTimeFormat(intlLocale.value, { timeZone: 'UTC', ...options })

const shown = computed(() => {
  const parts = []
  if (hasDate.value && picked.value)
    parts.push(
      fmt({ day: '2-digit', month: 'short', year: 'numeric' }).format(asDate(picked.value)),
    )
  if (hasTime.value && pickedTime.value) parts.push(timeKey(pickedTime.value))
  if (hasDate.value && !picked.value) return ''
  return parts.join(' · ')
})
const placeholderText = computed(
  () => props.placeholder || t(`datePicker.placeholder.${props.mode}`),
)

// ---- the panel ----
const open = ref(false)
const trigger = ref(null)
const panel = ref(null)
const position = ref({})
const view = ref(today()) // the month on show (its d is the focused day)
const draftTime = ref({ h: 0, min: 0 })

function place() {
  const box = trigger.value?.getBoundingClientRect()
  if (!box) return
  const width = 304
  const height = panel.value?.offsetHeight ?? 380
  const below = window.innerHeight - box.bottom
  // Below the field; above it when only that fits; else as low as the window allows.
  let top = box.bottom + 6
  if (below < height + 12)
    top = box.top > height + 12 ? box.top - height - 6 : window.innerHeight - height - 8
  top = Math.max(8, top)
  let left = rtl.value ? box.right - width : box.left
  left = Math.max(8, Math.min(left, window.innerWidth - width - 8))
  position.value = { top: `${top}px`, left: `${left}px`, width: `${width}px` }
}

function show() {
  if (props.disabled) return
  const minDay = parseDay(props.min)
  view.value = picked.value ?? (minDay && dayKey(minDay) > dayKey(today()) ? minDay : today())
  draftTime.value = pickedTime.value ?? { h: 0, min: 0 }
  open.value = true
  place()
  nextTick(() => {
    place()
    focusInside()
  })
}

function hide({ focusTrigger = true } = {}) {
  if (!open.value) return
  open.value = false
  if (focusTrigger) nextTick(() => trigger.value?.focus())
}

function focusInside() {
  const target = hasDate.value
    ? panel.value?.querySelector('[data-focused="true"]')
    : panel.value?.querySelector('input')
  target?.focus()
}

function onOutside(event) {
  if (panel.value?.contains(event.target) || trigger.value?.contains(event.target)) return
  hide({ focusTrigger: false })
}
function onViewport() {
  if (open.value) place()
}
watch(open, (isOpen) => {
  const method = isOpen ? 'addEventListener' : 'removeEventListener'
  document[method]('mousedown', onOutside, true)
  window[method]('resize', onViewport)
  window[method]('scroll', onViewport, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onOutside, true)
  window.removeEventListener('resize', onViewport)
  window.removeEventListener('scroll', onViewport, true)
})

// ---- writing the value ----
function write(day, time) {
  if (props.mode === 'date') model.value = dayKey(day)
  else if (props.mode === 'time') model.value = timeKey(time)
  else model.value = `${dayKey(day)}T${timeKey(time)}`
}

function choose(day) {
  if (outOfRange(day, props)) return
  view.value = day
  write(day, draftTime.value)
  if (props.mode === 'date') hide()
}

function setTime(part, raw) {
  const limit = part === 'h' ? 23 : 59
  const n = Math.max(0, Math.min(limit, Number.parseInt(raw, 10) || 0))
  draftTime.value = { ...draftTime.value, [part]: n }
  if (props.mode === 'time') write(null, draftTime.value)
  else if (picked.value) write(picked.value, draftTime.value)
}
function stepTime(part, by) {
  const limit = part === 'h' ? 24 : 60
  setTime(part, (draftTime.value[part] + by + limit) % limit)
}

function pickNow() {
  const day = today()
  const time = nowTime()
  draftTime.value = time
  view.value = day
  write(day, time)
  hide()
}

function clear() {
  model.value = ''
  hide()
}

// ---- the calendar ----
const days = computed(() => monthGrid(view.value, weekStart.value))
const weekdays = computed(() =>
  days.value
    .slice(0, 7)
    .map((day) => fmt({ weekday: rtl.value ? 'narrow' : 'short' }).format(asDate(day))),
)
const monthTitle = computed(() =>
  fmt({ month: 'long', year: 'numeric' }).format(asDate(view.value)),
)
const dayLabel = (day) =>
  fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(asDate(day))
const todayDay = today()

function move(by) {
  view.value = addDays(view.value, by)
  nextTick(focusInside)
}
function moveMonth(by) {
  view.value = addMonths(view.value, by)
  nextTick(focusInside)
}

function onGridKey(event) {
  const side = rtl.value ? -1 : 1
  const keys = {
    ArrowRight: () => move(side),
    ArrowLeft: () => move(-side),
    ArrowDown: () => move(7),
    ArrowUp: () => move(-7),
    PageDown: () => moveMonth(1),
    PageUp: () => moveMonth(-1),
    Home: () => move(-((weekday(view.value) - weekStart.value + 7) % 7)),
    End: () => move(6 - ((weekday(view.value) - weekStart.value + 7) % 7)),
    Enter: () => choose(view.value),
    ' ': () => choose(view.value),
  }
  if (!keys[event.key]) return
  event.preventDefault()
  keys[event.key]()
}

function onPanelKey(event) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    hide()
  }
}

const pad = (n) => String(n).padStart(2, '0')
const navButton =
  'inline-flex size-8 items-center justify-center rounded-control text-fg transition-colors hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none'
const footButton =
  'inline-flex h-8 items-center rounded-control px-3 type-strong-s transition-colors focus-visible:shadow-focus focus-visible:outline-none'
const timeBox =
  'h-9 w-12 rounded-control border border-edge-strong bg-card text-center type-body-m text-fg tabular-nums focus:border-edge-focus focus:shadow-focus focus:outline-none'
</script>

<!-- Date, date-and-time or time field in the app's own look (replaces the browser's pickers):
     the closed field matches the text inputs and shows the value like the rest of the app
     ("02 Jan 2027 · 06:00"); the open panel is a card with a month calendar (keyboard: arrows,
     Page Up/Down, Home/End, Enter, Esc) and hour and minute boxes. -->
<template>
  <AtlField :id="inputId" :label="label" :hint="hint" :error="error">
    <div class="relative">
      <button
        :id="inputId"
        ref="trigger"
        type="button"
        :class="[
          ...inputClasses({ invalid: !!error }),
          'flex items-center gap-2 text-start',
          { 'cursor-not-allowed !bg-subtle !text-fg-disabled': disabled },
        ]"
        :disabled="disabled"
        aria-haspopup="dialog"
        :aria-expanded="open"
        :aria-controls="open ? panelId : undefined"
        :aria-invalid="!!error || undefined"
        :aria-describedby="describedBy(inputId, { error, hint })"
        :data-value="model"
        @click="open ? hide() : show()"
        @keydown.down.prevent="show()"
      >
        <span class="min-w-0 flex-1 truncate" :class="{ 'text-fg-muted': !shown && !disabled }">
          {{ shown || placeholderText }}
        </span>
        <AppIcon :name="hasDate ? 'calendar' : 'clock'" class="shrink-0 text-fg-muted" />
      </button>
    </div>

    <Teleport to="body">
      <div
        v-if="open"
        :id="panelId"
        ref="panel"
        role="dialog"
        :aria-label="label || placeholderText"
        :dir="rtl ? 'rtl' : 'ltr'"
        class="fixed z-[2000] flex flex-col gap-3 rounded-card border border-edge bg-card p-3 text-fg shadow-dropdown"
        :style="position"
        @keydown="onPanelKey"
      >
        <template v-if="hasDate">
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              :class="navButton"
              :aria-label="t('datePicker.previous')"
              @click="moveMonth(-1)"
            >
              <AppIcon name="arrowleft" />
            </button>
            <p class="type-strong-m" aria-live="polite">{{ monthTitle }}</p>
            <button
              type="button"
              :class="navButton"
              :aria-label="t('datePicker.next')"
              @click="moveMonth(1)"
            >
              <AppIcon name="arrowright" />
            </button>
          </div>

          <div role="grid" class="grid grid-cols-7 gap-0.5" @keydown="onGridKey">
            <span
              v-for="(name, i) in weekdays"
              :key="`w${i}`"
              role="columnheader"
              class="flex h-8 items-center justify-center type-caption text-fg-muted"
              >{{ name }}</span
            >
            <button
              v-for="day in days"
              :key="dayKey(day)"
              type="button"
              role="gridcell"
              :tabindex="sameDay(day, view) ? 0 : -1"
              :data-focused="sameDay(day, view)"
              :data-day="dayKey(day)"
              :aria-label="dayLabel(day)"
              :aria-selected="sameDay(day, picked)"
              :aria-current="sameDay(day, todayDay) ? 'date' : undefined"
              :disabled="outOfRange(day, { min, max })"
              class="inline-flex h-8 items-center justify-center rounded-control type-body-s tabular-nums transition-colors focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:text-fg-disabled disabled:hover:bg-transparent"
              :class="[
                sameDay(day, picked)
                  ? 'bg-brand font-semibold text-fg-inverse hover:bg-brand-hover'
                  : 'hover:bg-subtle',
                day.m !== view.m && !sameDay(day, picked) ? 'text-fg-muted' : '',
                sameDay(day, todayDay) && !sameDay(day, picked)
                  ? 'font-semibold text-brand-secondary ring-1 ring-brand-secondary ring-inset'
                  : '',
              ]"
              @click="choose(day)"
            >
              {{ day.d }}
            </button>
          </div>
        </template>

        <div
          v-if="hasTime"
          class="flex items-center justify-between gap-3"
          :class="{ 'border-t border-edge pt-3': hasDate }"
        >
          <span class="type-strong-s text-fg-secondary">{{ t('datePicker.time') }}</span>
          <div class="flex items-center gap-1.5" dir="ltr">
            <input
              :id="`${inputId}-hour`"
              :value="pad(draftTime.h)"
              :class="timeBox"
              inputmode="numeric"
              maxlength="2"
              :aria-label="t('datePicker.hour')"
              @change="setTime('h', $event.target.value)"
              @keydown.up.prevent="stepTime('h', 1)"
              @keydown.down.prevent="stepTime('h', -1)"
              @focus="$event.target.select()"
            />
            <span class="type-strong-m">:</span>
            <input
              :id="`${inputId}-minute`"
              :value="pad(draftTime.min)"
              :class="timeBox"
              inputmode="numeric"
              maxlength="2"
              :aria-label="t('datePicker.minute')"
              @change="setTime('min', $event.target.value)"
              @keydown.up.prevent="stepTime('min', 1)"
              @keydown.down.prevent="stepTime('min', -1)"
              @focus="$event.target.select()"
            />
          </div>
        </div>
        <p v-if="mode === 'datetime' && !picked" class="type-caption text-fg-muted">
          {{ t('datePicker.pickDayFirst') }}
        </p>

        <div class="flex items-center justify-between gap-2 border-t border-edge pt-3">
          <button
            type="button"
            :class="[footButton, 'text-brand-secondary hover:bg-subtle']"
            @click="pickNow"
          >
            {{ mode === 'date' ? t('datePicker.today') : t('datePicker.now') }}
          </button>
          <div class="flex items-center gap-1">
            <button
              v-if="model"
              type="button"
              :class="[footButton, 'text-fg-secondary hover:bg-subtle']"
              @click="clear"
            >
              {{ t('datePicker.clear') }}
            </button>
            <button
              v-if="hasTime"
              type="button"
              :class="[footButton, 'bg-brand text-fg-inverse hover:bg-brand-hover']"
              @click="hide()"
            >
              {{ t('datePicker.done') }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </AtlField>
</template>
