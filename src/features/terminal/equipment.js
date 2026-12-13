// Terminal equipment for P-48 (FE-071), from port-api.yaml (Container terminal master data):
// GET/POST /terminals/{t}/equipment and PUT /terminals/{t}/equipment/{id}, with the reference
// lists GET /equipment-categories and GET /capability-types. The CT Administrator of the
// terminal changes it (`equipment.manage`). One row per category; available_quantity is
// computed by the server (quantity - maintenance - blocked) and never sent. Rows are never
// deleted: the API has no DELETE for them.
import { http } from '@/api/http'

export const equipmentPath = (terminalId) => `/terminals/${terminalId}/equipment`

async function all(path) {
  const { data } = await http.get(path, { params: { per_page: 100 } })
  return data.data ?? []
}

export const equipment = Object.freeze({
  list: (terminalId) => all(equipmentPath(terminalId)),
  async create(terminalId, body) {
    return (await http.post(equipmentPath(terminalId), body)).data
  },
  async update(terminalId, id, body) {
    return (await http.put(`${equipmentPath(terminalId)}/${id}`, body)).data
  },
  categories: () => all('/equipment-categories'),
  capabilityTypes: () => all('/capability-types'),
})

export const ROLES = Object.freeze(['VESSEL_HANDLING', 'CARGO_TRANSPORT', 'TRANSFER_SYSTEM'])
const MAX_QUANTITY = 100000
const VALUE = /^\d+(\.\d{1,3})?$/

export function equipmentForm(row) {
  return {
    equipment_category_id: row?.equipment_category.id ?? '',
    quantity: row ? String(row.quantity) : '',
    maintenance_quantity: row ? String(row.maintenance_quantity) : '0',
    blocked_quantity: row ? String(row.blocked_quantity) : '0',
    capabilities: (row?.capabilities ?? []).map((c) => ({
      capability_type_id: c.capability_type_id,
      value: String(c.value),
    })),
  }
}

const whole = (text) => (/^\d+$/.test(String(text).trim()) ? Number(text) : NaN)

// What the form shows as available, as the server will compute it.
export function availableOf(form) {
  const [q, m, b] = [form.quantity, form.maintenance_quantity, form.blocked_quantity].map(whole)
  return [q, m, b].some(Number.isNaN) ? null : q - m - b
}

export function equipmentErrors(form, { isNew }) {
  const errors = {}
  if (isNew && !form.equipment_category_id) errors.equipment_category_id = 'validation.required'
  const quantity = whole(form.quantity)
  if (!String(form.quantity).trim()) errors.quantity = 'validation.required'
  else if (Number.isNaN(quantity) || quantity < 1 || quantity > MAX_QUANTITY)
    errors.quantity = 'equipment.form.errors.quantity'
  for (const field of ['maintenance_quantity', 'blocked_quantity']) {
    const value = whole(form[field])
    if (Number.isNaN(value) || value > MAX_QUANTITY) errors[field] = 'equipment.form.errors.units'
  }
  if (!errors.quantity && !errors.maintenance_quantity && !errors.blocked_quantity) {
    if (availableOf(form) < 0) errors.blocked_quantity = 'errors.equipment.units_exceed_quantity'
  }
  const seen = new Set()
  form.capabilities.forEach((c, i) => {
    if (!c.capability_type_id)
      errors[`capabilities.${i}.capability_type_id`] = 'validation.required'
    else if (seen.has(c.capability_type_id))
      errors[`capabilities.${i}.capability_type_id`] = 'equipment.form.errors.twice'
    seen.add(c.capability_type_id)
    const text = String(c.value).trim()
    if (!text) errors[`capabilities.${i}.value`] = 'validation.required'
    else if (!VALUE.test(text) || Number(text) > 999999999.999)
      errors[`capabilities.${i}.value`] = 'equipment.form.errors.value'
  })
  return errors
}

const capabilitiesBody = (form) =>
  form.capabilities.map((c) => ({
    capability_type_id: Number(c.capability_type_id),
    value: Number(c.value),
  }))

export const createBody = (form) => ({
  equipment_category_id: Number(form.equipment_category_id),
  quantity: whole(form.quantity),
  maintenance_quantity: whole(form.maintenance_quantity),
  blocked_quantity: whole(form.blocked_quantity),
  capabilities: capabilitiesBody(form),
})

export const updateBody = (form, version) => ({
  quantity: whole(form.quantity),
  maintenance_quantity: whole(form.maintenance_quantity),
  blocked_quantity: whole(form.blocked_quantity),
  capabilities: capabilitiesBody(form),
  version,
})

// "65" with its unit's short form, e.g. "65 t".
export const UNIT_KEYS = Object.freeze({
  TONNES: 't',
  METRES: 'm',
  TONNES_PER_HOUR: 'tph',
  CUBIC_METRES_PER_HOUR: 'm3h',
  MOVES_PER_HOUR: 'mph',
  COUNT: 'count',
  BAR: 'bar',
})
