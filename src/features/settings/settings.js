// Operational settings for P-62 (FE-051), from port-api.yaml (Master data):
// GET /port-settings and PUT /port-settings/{setting_key} (the value only; keys, types, limits
// and descriptions come from the seeds), and the port shifts: GET/POST /port-shifts and
// PATCH /port-shifts/{id}. Every write sends the `version` it read (409 when stale).
import { http } from '@/api/http'
import { createResource } from '@/api/resource'

export const SETTINGS_PATH = '/port-settings'

export const portSettings = Object.freeze({
  path: SETTINGS_PATH,
  // The port has a handful of settings: one page of 100 holds them all.
  async list() {
    const { data } = await http.get(SETTINGS_PATH, { params: { per_page: 100 } })
    return data.data ?? []
  },
  async update(key, value, version) {
    const url = `${SETTINGS_PATH}/${encodeURIComponent(key)}`
    return (await http.put(url, { value, version })).data
  },
})

const shiftsBase = createResource('/port-shifts')
export const portShifts = Object.freeze({
  ...shiftsBase,
  async update(id, body) {
    return (await http.patch(`/port-shifts/${id}`, body)).data
  },
})

// ---- Settings. Inputs hold text (a checkbox for BOOL, JSON as pretty text). ----

export function settingText(setting) {
  const { value_type: type, value } = setting
  if (type === 'BOOL') return value === true
  if (type === 'JSON') return value == null ? '' : JSON.stringify(value, null, 2)
  return value == null ? '' : String(value)
}

// { [setting_key]: input value } for the whole list.
export const settingsForm = (settings) =>
  Object.fromEntries((settings ?? []).map((s) => [s.setting_key, settingText(s)]))

const INTEGER = /^-?\d+$/
const DECIMAL = /^-?\d+(\.\d{1,6})?$/
const APP_VERSION = /^\d+\.\d+\.\d+$/

// The value to send, with the JSON type of the setting (DECIMAL goes as text, which keeps its
// exact digits; the API accepts both).
export function settingValue(setting, input) {
  switch (setting.value_type) {
    case 'INT':
      return Number(String(input).trim())
    case 'DECIMAL':
      return String(input).trim()
    case 'BOOL':
      return input === true
    case 'JSON':
      return JSON.parse(input)
    default:
      return String(input).trim()
  }
}

// The checks the server makes on one value, as an i18n key ('' when it looks fine). Rules that
// need two settings (window and step, TTL and timeout) are left to the server.
export function settingError(setting, input) {
  const type = setting.value_type
  if (type === 'BOOL') return ''
  const text = String(input).trim()
  if (!text) return 'validation.required'
  if (type === 'JSON') {
    try {
      const parsed = JSON.parse(text)
      return parsed && typeof parsed === 'object' ? '' : 'errors.port_settings.invalid_json'
    } catch {
      return 'errors.port_settings.invalid_json'
    }
  }
  if (type === 'INT' && !INTEGER.test(text)) return 'errors.port_settings.invalid_int'
  if (type === 'DECIMAL' && !DECIMAL.test(text)) return 'errors.port_settings.invalid_decimal'
  if (type === 'INT' || type === 'DECIMAL') {
    if (setting.min != null && Number(text) < setting.min) return 'errors.port_settings.below_min'
    if (setting.max != null && Number(text) > setting.max) return 'errors.port_settings.above_max'
  }
  if (setting.setting_key === 'min_app_version' && !APP_VERSION.test(text))
    return 'errors.port_settings.app_version_format'
  return ''
}

// The settings whose input differs from what was loaded, in list order.
export function changedSettings(settings, form) {
  return (settings ?? []).filter((s) => {
    const input = form[s.setting_key]
    return s.value_type === 'BOOL'
      ? input !== settingText(s)
      : String(input).trim() !== String(settingText(s)).trim()
  })
}

// "Between 1 and 168", "At least 0", "At most 10" or '' — as [key, params] for t().
export function limitsHint(setting) {
  const { min, max } = setting
  if (min != null && max != null) return ['settings.limits.between', { min, max }]
  if (min != null) return ['settings.limits.min', { min }]
  if (max != null) return ['settings.limits.max', { max }]
  return null
}

// reminder_lead_minutes -> "Reminder lead minutes", for keys without a translated label.
export function keyLabel(key) {
  const words = key.replaceAll('_', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// ---- Shifts ----

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export function shiftForm(shift) {
  return {
    code: shift?.code ?? '',
    name: shift?.name ?? '',
    start_time: shift?.start_time ?? '',
    end_time: shift?.end_time ?? '',
  }
}

export function shiftErrors(form) {
  const errors = {}
  const code = form.code.trim()
  if (!code) errors.code = 'validation.required'
  else if (code.length > 20) errors.code = 'validation.max'
  const name = form.name.trim()
  if (!name) errors.name = 'validation.required'
  else if (name.length > 60) errors.name = 'validation.max'
  for (const field of ['start_time', 'end_time']) {
    if (!form[field]) errors[field] = 'validation.required'
    else if (!TIME.test(form[field])) errors[field] = 'settings.shifts.errors.time'
  }
  if (!errors.start_time && !errors.end_time && form.start_time === form.end_time)
    errors.end_time = 'settings.shifts.errors.sameTime'
  return errors
}

export const shiftBody = (form) => ({
  code: form.code.trim(),
  name: form.name.trim(),
  start_time: form.start_time,
  end_time: form.end_time,
})

// Does the shift end on the next day? (end before start, as the API counts it)
export const endsNextDay = (form) => !!form.start_time && form.end_time < form.start_time
