// Port terminals for P-27 (FE-048), from port-api.yaml (Master data): GET/POST /terminals,
// GET/PUT /terminals/{id}, POST /terminals/{id}/activate|deactivate. `code` and `terminal_type`
// are fixed after create; every write sends the `version` it read (409 when stale).
import { http } from '@/api/http'
import { createResource } from '@/api/resource'
import { boundaryErrors, boundaryPoints, boundaryPolygon, text } from '@/components/points/points'

const base = createResource('/terminals')

export const terminals = Object.freeze({
  ...base,
  async update(id, body) {
    return (await http.put(`/terminals/${id}`, body)).data
  },
  async setActive(id, active, version) {
    const action = active ? 'activate' : 'deactivate'
    return (await http.post(`/terminals/${id}/${action}`, { version })).data
  },
})

export const TERMINAL_TYPES = Object.freeze(['CONTAINER', 'NON_CONTAINER'])
export const TYPE_FILTERS = Object.freeze(['', ...TERMINAL_TYPES])
export const STATUS_FILTERS = Object.freeze(['', 'active', 'inactive'])

// A port has a handful of terminals: one page of 100 holds them all.
export function terminalParams({ q, type, status }) {
  const params = { per_page: 100 }
  const search = q?.trim()
  if (search) params.q = search
  if (type) params.terminal_type = type
  if (status === 'active') params.is_active = 1
  if (status === 'inactive') params.is_active = 0
  return params
}

export function terminalForm(terminal) {
  return {
    code: text(terminal?.code),
    name: text(terminal?.name),
    terminal_type: text(terminal?.terminal_type),
    boundary: boundaryPoints(terminal?.boundary_coordinates),
  }
}

// Field errors before sending, as i18n keys. The server checks again (unique code and name).
export function terminalErrors(form, { isNew }) {
  const errors = {}
  if (isNew) {
    const code = form.code.trim()
    if (!code) errors.code = 'validation.required'
    else if (code.length > 20) errors.code = 'validation.max'
    if (!TERMINAL_TYPES.includes(form.terminal_type)) errors.terminal_type = 'validation.required'
  }
  const name = form.name.trim()
  if (!name) errors.name = 'validation.required'
  else if (name.length > 120) errors.name = 'validation.max'
  boundaryErrors(form.boundary, errors)
  return errors
}

export const createBody = (form) => ({
  code: form.code.trim(),
  name: form.name.trim(),
  terminal_type: form.terminal_type,
  boundary_coordinates: boundaryPolygon(form.boundary),
})

export const updateBody = (form, version) => ({
  name: form.name.trim(),
  boundary_coordinates: boundaryPolygon(form.boundary),
  version,
})

// The port boundary and position, for the terminal map: the boundary is drawn behind the
// terminal's own, and the map opens on the port while the terminal has no boundary yet.
export async function portArea() {
  const { data } = await http.get('/port-profile')
  return {
    boundary: data?.boundary_coordinates ?? null,
    center: data ? { latitude: data.latitude, longitude: data.longitude } : null,
  }
}
