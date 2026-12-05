// Safety constraints for P-59 (FE-076), from port-api.yaml 1.21.0 (Master data): the limits
// (GET/POST /safety-constraints, PUT /safety-constraints/{id}, POST .../{id}/close), their types
// (GET /constraint-types) and the tide constituent sets (GET /tide-constituent-sets, POST
// .../{id}/activate). The Marine Safety Officer changes them. There is no delete: an upcoming
// constraint is edited, one in force is closed (or its end moved), an expired one is history.
import { http } from '@/api/http'
import { createResource } from '@/api/resource'

const base = createResource('/safety-constraints')

export const constraints = Object.freeze({
  ...base,
  async update(id, body) {
    return (await http.put(`/safety-constraints/${id}`, body)).data
  },
  // Without `activeTo` the constraint ends now.
  async close(id, { activeTo, version }) {
    const body = activeTo ? { active_to: activeTo, version } : { version }
    return (await http.post(`/safety-constraints/${id}/close`, body)).data
  },
})

export const TIDE_SETS_PATH = '/tide-constituent-sets'
export const tideSets = Object.freeze({
  path: TIDE_SETS_PATH,
  async list() {
    const { data } = await http.get(TIDE_SETS_PATH, { params: { per_page: 100 } })
    return data.data ?? []
  },
  async activate(id) {
    return (await http.post(`${TIDE_SETS_PATH}/${id}/activate`)).data
  },
})

export const TYPES_PATH = '/constraint-types'

// The reference lists the form picks from. Each is short: one page of 100 holds it.
async function all(path) {
  const { data } = await http.get(path, { params: { per_page: 100 } })
  return data.data ?? []
}
export const lookups = Object.freeze({
  types: () => all(TYPES_PATH),
  terminals: () => all('/terminals'),
  berths: () => all('/berths'),
  imdgClasses: () => all('/imdg-classes'),
  equipmentCategories: () => all('/equipment-categories'),
})

export const STATES = Object.freeze(['ACTIVE', 'UPCOMING', 'EXPIRED'])
export const STATE_FILTERS = Object.freeze(['', ...STATES])
export const PAGE_SIZE = 25

export function constraintParams({ state, type, terminal, page = 1 }) {
  const params = { page, per_page: PAGE_SIZE }
  if (state) params.state = state
  if (type) params.constraint_type_id = Number(type)
  if (terminal) params.terminal_id = Number(terminal)
  return params
}

// Hard-limit types with no port-wide constraint in force: the AI workers stop with
// CONFIGURATION_ERROR until one is added, so the page warns about them.
export const missingHardLimits = (types) =>
  types.filter((type) => type.is_hard_safety_limit && type.has_active_port_wide === false)

// What each state allows (port-api.yaml): UPCOMING edits every field but the type, ACTIVE only
// its end (or is closed), EXPIRED nothing.
export const canEdit = (row) => row.state === 'UPCOMING' || row.state === 'ACTIVE'
export const canClose = (row) => row.state === 'ACTIVE'

// ---- Dates. The API sends and takes UTC ISO; the form uses the browser's local time
// (<input type="datetime-local">) until the port-time helper of DEC-45 exists. ----
const pad = (n) => String(n).padStart(2, '0')

export function toLocalInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromLocalInput(value) {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

// ---- Form ----
const idText = (value) => (value == null ? '' : String(value))

export function constraintForm(row, now = new Date()) {
  return {
    constraint_type_id: idText(row?.constraint_type_id),
    value: row ? String(row.value) : '',
    terminal_id: idText(row?.terminal_id),
    berth_id: idText(row?.berth_id),
    imdg_class: row?.imdg_class ?? '',
    equipment_category_id: idText(row?.equipment_category_id),
    active_from: row ? toLocalInput(row.active_from) : toLocalInput(now.toISOString()),
    active_to: toLocalInput(row?.active_to),
  }
}

const VALUE_PATTERN = /^\d+(\.\d{1,3})?$/
const MAX_VALUE = 999999999.999

// Field errors before sending, as i18n keys. `type` is the chosen ConstraintType; `row` the
// constraint being edited (null on create). The server checks again.
export function constraintErrors(form, { type, row = null, now = new Date() } = {}) {
  const errors = {}
  const onlyEnd = row?.state === 'ACTIVE'
  if (!row && !form.constraint_type_id) errors.constraint_type_id = 'validation.required'
  if (!onlyEnd) {
    const value = String(form.value).trim()
    if (!value) errors.value = 'validation.required'
    else if (!VALUE_PATTERN.test(value) || Number(value) > MAX_VALUE)
      errors.value = 'safety.form.valueRule'
    else if (type?.unit === 'PERCENT' && Number(value) > 100)
      errors.value = 'errors.safety_constraints.percent_range'
    else if (type?.unit === 'DEGREES' && Number(value) >= 360)
      errors.value = 'errors.safety_constraints.degrees_range'
    if (form.berth_id && !form.terminal_id)
      errors.terminal_id = 'errors.safety_constraints.terminal_required'
    if (!fromLocalInput(form.active_from)) errors.active_from = 'validation.required'
  }
  const from = fromLocalInput(form.active_from)
  const to = fromLocalInput(form.active_to)
  if (form.active_to && !to) errors.active_to = 'validation.invalid'
  else if (to && from && to <= from) errors.active_to = 'errors.safety_constraints.period_invalid'
  else if (onlyEnd && to && new Date(to) < now)
    errors.active_to = 'errors.safety_constraints.end_in_past'
  return errors
}

const idOrNull = (value) => (value === '' || value == null ? null : Number(value))

function scopeBody(form) {
  return {
    terminal_id: idOrNull(form.terminal_id),
    berth_id: idOrNull(form.berth_id),
    imdg_class: form.imdg_class || null,
    equipment_category_id: idOrNull(form.equipment_category_id),
  }
}

export function createBody(form) {
  return {
    constraint_type_id: Number(form.constraint_type_id),
    value: Number(form.value),
    ...scopeBody(form),
    active_from: fromLocalInput(form.active_from),
    active_to: fromLocalInput(form.active_to),
  }
}

// In force, only the end can change; the vessel type (no picker yet) is never sent, so it keeps
// its value.
export function updateBody(form, row) {
  const end = { active_to: fromLocalInput(form.active_to), version: row.version }
  if (row.state === 'ACTIVE') return end
  return {
    value: Number(form.value),
    ...scopeBody(form),
    active_from: fromLocalInput(form.active_from),
    ...end,
  }
}

// Berths offered for the chosen terminal: those linked to it (a shared berth has several).
export const berthsOf = (berths, terminalId) =>
  terminalId
    ? berths.filter((b) => (b.terminals ?? []).some((t) => String(t.id) === String(terminalId)))
    : []
