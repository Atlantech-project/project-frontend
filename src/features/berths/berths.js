// Port berths for P-28 (FE-049), from port-api.yaml (Master data): GET/POST /berths,
// GET/PUT /berths/{id} and POST /berths/{id}/activate|maintenance|deactivate. `code` is fixed
// after create and `status` changes only through the actions; every write sends the `version`
// it read (409 when stale). A berth links to one or more terminals (shared berth, DEC-51).
import { http } from '@/api/http'
import { createResource } from '@/api/resource'
import { coordinateErrors, isNumber, text } from '@/components/points/points'

const base = createResource('/berths')

export const berths = Object.freeze({
  ...base,
  async update(id, body) {
    return (await http.put(`/berths/${id}`, body)).data
  },
  // action: 'activate' | 'maintenance' | 'deactivate'
  async setStatus(id, action, version) {
    return (await http.post(`/berths/${id}/${action}`, { version })).data
  },
})

// The terminals a berth can link to, for the picker and the filter. A port has a handful.
export async function listTerminals() {
  const { data } = await http.get('/terminals', { params: { per_page: 100 } })
  return data.data ?? []
}

export const BERTH_STATUSES = Object.freeze(['ACTIVE', 'MAINTENANCE', 'INACTIVE'])
export const STATUS_FILTERS = Object.freeze(['', ...BERTH_STATUSES])

// The status actions offered for a berth in each status.
export const STATUS_ACTIONS = Object.freeze({
  ACTIVE: ['maintenance', 'deactivate'],
  MAINTENANCE: ['activate', 'deactivate'],
  INACTIVE: ['activate'],
})

// A port has a few dozen berths at most: one page of 100 holds them all.
export function berthParams({ q, terminal, status }) {
  const params = { per_page: 100 }
  const search = q?.trim()
  if (search) params.q = search
  if (terminal) params.terminal_id = Number(terminal)
  if (status) params.status = status
  return params
}

export function berthForm(berth) {
  return {
    code: text(berth?.code),
    name: text(berth?.name),
    terminal_ids: (berth?.terminals ?? []).map((t) => t.id).sort((a, b) => a - b),
    length: text(berth?.length),
    water_depth: text(berth?.water_depth),
    depth_datum: text(berth?.depth_datum),
    max_vessel_loa: text(berth?.max_vessel_loa),
    latitude: text(berth?.latitude),
    longitude: text(berth?.longitude),
  }
}

const TWO_DECIMALS = /^\d+(\.\d{1,2})?$/

function measure(form, field, max, errors) {
  const value = form[field].trim()
  if (!value) errors[field] = 'validation.required'
  else if (!isNumber(value)) errors[field] = 'validation.numeric'
  else if (Number(value) <= 0) errors[field] = 'berths.errors.positive'
  else if (Number(value) > max) errors[field] = 'berths.errors.tooLarge'
  else if (!TWO_DECIMALS.test(value)) errors[field] = 'berths.errors.decimals'
}

// Field errors before sending, as i18n keys. The server checks again (unique code, active
// terminals, the channels' depth datum).
export function berthErrors(form, { isNew }) {
  const errors = {}
  if (isNew) {
    const code = form.code.trim()
    if (!code) errors.code = 'validation.required'
    else if (code.length > 30) errors.code = 'validation.max'
  }
  if (form.name.trim().length > 80) errors.name = 'validation.max'
  if (!form.terminal_ids.length) errors.terminal_ids = 'berths.errors.terminals'
  measure(form, 'length', 99999.99, errors)
  measure(form, 'water_depth', 9999.99, errors)
  measure(form, 'max_vessel_loa', 99999.99, errors)
  if (!errors.length && !errors.max_vessel_loa && Number(form.max_vessel_loa) > Number(form.length))
    errors.max_vessel_loa = 'errors.berths.loa_exceeds_length'
  const datum = form.depth_datum.trim()
  if (!datum) errors.depth_datum = 'validation.required'
  else if (datum.length > 40) errors.depth_datum = 'validation.max'
  // The location is optional, but a point needs both values.
  if (form.latitude.trim() || form.longitude.trim()) coordinateErrors(form, '', errors)
  return errors
}

const coordinate = (value) => (value.trim() ? Number(value) : null)

function fields(form) {
  return {
    name: form.name.trim() || null,
    length: Number(form.length),
    water_depth: Number(form.water_depth),
    depth_datum: form.depth_datum.trim(),
    max_vessel_loa: Number(form.max_vessel_loa),
    latitude: coordinate(form.latitude),
    longitude: coordinate(form.longitude),
    terminal_ids: [...form.terminal_ids],
  }
}

export const createBody = (form) => ({ code: form.code.trim(), ...fields(form) })

export const updateBody = (form, version) => ({ ...fields(form), version })

// "Terminal A, Terminal B" for the list.
export const terminalNames = (berth) => (berth.terminals ?? []).map((t) => t.name).join(', ')

// "31.2102, 29.8570", or '' when the berth has no location.
export function location(berth) {
  if (berth.latitude == null || berth.longitude == null) return ''
  return `${berth.latitude}, ${berth.longitude}`
}
