// Tug fleet for P-45 (FE-068), from port-api.yaml (Master data): GET/POST /tugboats and
// PATCH /tugboats/{id}. The Tug Manager changes the fleet (`tug-fleet.manage`); the Tug Officer
// reads it. A tug is never deleted: deactivating is `status: INACTIVE`, and the row and its tug
// master link are kept. BUSY is set only by the Tug Master's tablet.
import { http } from '@/api/http'
import { createResource } from '@/api/resource'

const base = createResource('/tugboats')

export const tugboats = Object.freeze({
  ...base,
  async update(id, body) {
    return (await http.patch(`/tugboats/${id}`, body)).data
  },
})

export const STATUSES = Object.freeze(['AVAILABLE', 'BUSY', 'MAINTENANCE', 'INACTIVE'])
// The statuses the Tug Manager may set (CreateTugboatRequest / UpdateTugboatRequest).
export const SETTABLE_STATUSES = Object.freeze(['AVAILABLE', 'MAINTENANCE', 'INACTIVE'])
export const STATUS_FILTERS = Object.freeze(['', ...STATUSES])
// The only unit accepted on writes for now (DEC-20).
export const POWER_UNIT = 'BOLLARD_PULL_TONNES'

// A port has a few dozen tugs: one page of 100 holds them all.
export function tugParams({ status }) {
  const params = { per_page: 100 }
  if (status) params.status = status
  return params
}

// ---- Tug form ----

const DECIMAL = /^\d+(\.\d{1,2})?$/
const MAX = 999999.99

export function tugForm(tug) {
  return {
    name: tug?.name ?? '',
    tug_power: tug?.tug_power ?? '',
    capacity: tug?.capacity ?? '',
    status: tug ? tug.status : 'AVAILABLE',
  }
}

// A required or optional decimal: more than 0, at most 999999.99, two places at most.
function decimalError(text, required) {
  const value = String(text ?? '').trim()
  if (!value) return required ? 'validation.required' : ''
  if (!DECIMAL.test(value)) return 'tugs.form.errors.number'
  if (Number(value) <= 0 || Number(value) > MAX) return 'tugs.form.errors.range'
  return ''
}

export function tugErrors(form) {
  const errors = {}
  const name = form.name.trim()
  if (!name) errors.name = 'validation.required'
  else if (name.length > 100) errors.name = 'validation.max'
  const power = decimalError(form.tug_power, true)
  if (power) errors.tug_power = power
  const capacity = decimalError(form.capacity, false)
  if (capacity) errors.capacity = capacity
  return errors
}

const capacityValue = (text) => (String(text ?? '').trim() ? String(text).trim() : null)

export const createBody = (form) => ({
  name: form.name.trim(),
  tug_power: String(form.tug_power).trim(),
  tug_power_unit: POWER_UNIT,
  capacity: capacityValue(form.capacity),
  status: form.status,
})

// BUSY comes from the tablet and can't be sent back: the status is left out until the Tug
// Manager picks one of the settable statuses.
export function updateBody(form, version) {
  const body = {
    name: form.name.trim(),
    tug_power: String(form.tug_power).trim(),
    tug_power_unit: POWER_UNIT,
    capacity: capacityValue(form.capacity),
    version,
  }
  if (SETTABLE_STATUSES.includes(form.status)) body.status = form.status
  return body
}
