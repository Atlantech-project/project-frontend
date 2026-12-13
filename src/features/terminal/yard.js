// Container yard structure for P-49 (FE-072), from port-api.yaml (Container terminal master
// data): yards → zones → blocks → slots of one terminal. The CT Administrator changes it
// (`yard.manage`); slot status (ACTIVE/BLOCKED) has its own ability. Capacity is never stored:
// a zone counts its slots, blocked and occupied ones. A yard is never deleted (INACTIVE instead);
// an empty zone and a block whose slots are all free can be deleted. A block's size is set as
// bays x rows x tiers (at most 5000 slots) and the server adds or removes slots to match.
import { http } from '@/api/http'

const base = (t) => `/terminals/${t}`
const PER_PAGE = 100

async function page(path, params = {}) {
  const { data } = await http.get(path, { params: { per_page: PER_PAGE, ...params } })
  return data
}
async function first(path, params) {
  return (await page(path, params)).data ?? []
}
// Every page: the slots of a block can be thousands (per_page is at most 100).
async function every(path, params = {}) {
  const head = await page(path, { ...params, page: 1 })
  const pages = Math.ceil((head.meta?.total ?? 0) / PER_PAGE)
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
      page(path, { ...params, page: i + 2 }).then((d) => d.data ?? []),
    ),
  )
  return [...(head.data ?? []), ...rest.flat()]
}

export const yard = Object.freeze({
  zoneTypes: () => first('/yard-zone-types'),
  imdgClasses: () => first('/imdg-classes'),

  yards: (t) => first(`${base(t)}/yards`),
  async createYard(t, body) {
    return (await http.post(`${base(t)}/yards`, body)).data
  },
  async updateYard(t, id, body) {
    return (await http.put(`${base(t)}/yards/${id}`, body)).data
  },

  zones: (t, yardId) => first(`${base(t)}/yards/${yardId}/zones`),
  async zone(t, id) {
    return (await http.get(`${base(t)}/yard-zones/${id}`)).data
  },
  async createZone(t, yardId, body) {
    return (await http.post(`${base(t)}/yards/${yardId}/zones`, body)).data
  },
  async updateZone(t, id, body) {
    return (await http.put(`${base(t)}/yard-zones/${id}`, body)).data
  },
  async deleteZone(t, id, version) {
    await http.delete(`${base(t)}/yard-zones/${id}`, { data: { version } })
  },

  blocks: (t, zoneId) => first(`${base(t)}/yard-zones/${zoneId}/blocks`),
  async block(t, id) {
    return (await http.get(`${base(t)}/yard-blocks/${id}`)).data
  },
  async createBlock(t, zoneId, body) {
    return (await http.post(`${base(t)}/yard-zones/${zoneId}/blocks`, body)).data
  },
  async renameBlock(t, id, body) {
    return (await http.put(`${base(t)}/yard-blocks/${id}`, body)).data
  },
  async setLayout(t, id, body) {
    return (await http.put(`${base(t)}/yard-blocks/${id}/layout`, body)).data
  },
  async deleteBlock(t, id, version) {
    await http.delete(`${base(t)}/yard-blocks/${id}`, { data: { version } })
  },

  slots: (t, blockId) => every(`${base(t)}/yard-blocks/${blockId}/slots`),
  async setStack(t, blockId, body) {
    return (await http.post(`${base(t)}/yard-blocks/${blockId}/stack-status`, body)).data
  },
  async setSlot(t, id, body) {
    return (await http.put(`${base(t)}/yard-slots/${id}`, body)).data
  },
})

export const FACILITY_STATUSES = Object.freeze(['ACTIVE', 'MAINTENANCE', 'INACTIVE'])
export const MAX_SLOTS = 5000
export const LIMITS = Object.freeze({ bays: 200, rows: 200, tiers: 20 })

const CODE_MAX = 30
const DECIMAL = /^\d+(\.\d{1,2})?$/
const WHOLE = /^\d+$/
const blank = (v) => v == null || String(v).trim() === ''
const num = (v) => (blank(v) ? null : Number(v))
const text = (v) => (v == null ? '' : String(v))

// ---- Yard ----
export function yardForm(record) {
  return {
    code: record?.code ?? '',
    name: record?.name ?? '',
    status: record?.status ?? 'ACTIVE',
    area: text(record?.area),
    max_floor_load: text(record?.max_floor_load),
    latitude: text(record?.latitude),
    longitude: text(record?.longitude),
  }
}

function positive(value, max) {
  const v = String(value).trim()
  return DECIMAL.test(v) && Number(v) > 0 && Number(v) <= max
}
function coordinate(value, limit) {
  const v = Number(String(value).trim())
  return /^-?\d+(\.\d+)?$/.test(String(value).trim()) && v >= -limit && v <= limit
}

export function yardErrors(form) {
  const errors = {}
  if (blank(form.code)) errors.code = 'validation.required'
  else if (form.code.trim().length > CODE_MAX) errors.code = 'yard.errors.codeLength'
  if (blank(form.name)) errors.name = 'validation.required'
  else if (form.name.trim().length > 100) errors.name = 'yard.errors.nameLength'
  if (!blank(form.area) && !positive(form.area, 9999999999.99)) errors.area = 'yard.errors.positive'
  if (!blank(form.max_floor_load) && !positive(form.max_floor_load, 9999.99))
    errors.max_floor_load = 'yard.errors.positive'
  if (!blank(form.latitude) && !coordinate(form.latitude, 90))
    errors.latitude = 'yard.errors.latitude'
  if (!blank(form.longitude) && !coordinate(form.longitude, 180))
    errors.longitude = 'yard.errors.longitude'
  if (blank(form.latitude) !== blank(form.longitude))
    errors[blank(form.latitude) ? 'latitude' : 'longitude'] = 'yard.errors.bothCoordinates'
  return errors
}

export const yardBody = (form) => ({
  code: form.code.trim(),
  name: form.name.trim(),
  status: form.status,
  area: num(form.area),
  max_floor_load: num(form.max_floor_load),
  latitude: num(form.latitude),
  longitude: num(form.longitude),
})

// ---- Zone ----
export const OOG_LIMITS = Object.freeze([
  ['max_length', 9999.99],
  ['max_width', 9999.99],
  ['max_height', 9999.99],
  ['max_weight', 999999.99],
])

export function zoneForm(zone) {
  const d = zone?.detail ?? {}
  return {
    yard_zone_type_id: zone?.zone_type?.id ?? '',
    code: zone?.code ?? '',
    total_power_plugs: text(d.total_power_plugs),
    power_type: d.power_type ?? '',
    imdg_classes: [...(d.imdg_classes ?? [])],
    max_length: text(d.max_length),
    max_width: text(d.max_width),
    max_height: text(d.max_height),
    max_weight: text(d.max_weight),
  }
}

// `kind` is the zone type's zone_detail: NONE, REEFER, DANGEROUS_GOODS or OOG.
export function zoneErrors(form, kind, { isNew = true } = {}) {
  const errors = {}
  if (isNew && blank(form.yard_zone_type_id)) errors.yard_zone_type_id = 'validation.required'
  if (blank(form.code)) errors.code = 'validation.required'
  else if (form.code.trim().length > CODE_MAX) errors.code = 'yard.errors.codeLength'
  if (kind === 'REEFER') {
    const plugs = String(form.total_power_plugs).trim()
    if (!plugs) errors.total_power_plugs = 'validation.required'
    else if (!WHOLE.test(plugs) || Number(plugs) < 1 || Number(plugs) > 100000)
      errors.total_power_plugs = 'yard.errors.plugs'
    if (form.power_type.trim().length > 30) errors.power_type = 'yard.errors.powerType'
  }
  if (kind === 'DANGEROUS_GOODS' && !form.imdg_classes.length)
    errors.imdg_classes = 'yard.errors.imdg'
  if (kind === 'OOG')
    for (const [field, max] of OOG_LIMITS)
      if (!blank(form[field]) && !positive(form[field], max)) errors[field] = 'yard.errors.positive'
  return errors
}

// Only the fields of the zone's kind are sent: the others are refused by the API.
export function zoneBody(form, kind, { isNew = true } = {}) {
  const body = { code: form.code.trim() }
  if (isNew) body.yard_zone_type_id = Number(form.yard_zone_type_id)
  if (kind === 'REEFER') {
    body.total_power_plugs = Number(form.total_power_plugs)
    body.power_type = form.power_type.trim() || null
  }
  if (kind === 'DANGEROUS_GOODS') body.imdg_classes = [...new Set(form.imdg_classes)]
  if (kind === 'OOG') for (const [field] of OOG_LIMITS) body[field] = num(form[field])
  return body
}

// Share of the zone's slots that hold a container, as a whole percent (null when empty).
export const occupancy = (capacity) =>
  capacity?.slots ? Math.round((capacity.occupied / capacity.slots) * 100) : null

export function yardTotals(zones) {
  return zones.reduce(
    (sum, z) => ({
      slots: sum.slots + (z.capacity?.slots ?? 0),
      occupied: sum.occupied + (z.capacity?.occupied ?? 0),
      blocked: sum.blocked + (z.capacity?.blocked ?? 0),
      blocks: sum.blocks + (z.blocks_count ?? 0),
    }),
    { slots: 0, occupied: 0, blocked: 0, blocks: 0 },
  )
}

// ---- Block ----
export function codeErrors(code) {
  if (blank(code)) return { code: 'validation.required' }
  if (code.trim().length > CODE_MAX) return { code: 'yard.errors.codeLength' }
  return {}
}

export const layoutForm = (block) => ({
  bays: block?.bays ? String(block.bays) : '',
  rows: block?.rows ? String(block.rows) : '',
  tiers: block?.tiers ? String(block.tiers) : '',
})

export function layoutErrors(form) {
  const errors = {}
  for (const [field, max] of Object.entries(LIMITS)) {
    const v = String(form[field]).trim()
    if (!v) errors[field] = 'validation.required'
    else if (!WHOLE.test(v) || Number(v) < 1 || Number(v) > max)
      errors[field] = `yard.errors.${field}`
  }
  if (!Object.keys(errors).length && slotsOf(form) > MAX_SLOTS) errors.bays = 'yard.errors.tooMany'
  return errors
}

export const slotsOf = (form) => {
  const [b, r, t] = ['bays', 'rows', 'tiers'].map((k) => Number(form[k]))
  return Number.isInteger(b) &&
    Number.isInteger(r) &&
    Number.isInteger(t) &&
    b > 0 &&
    r > 0 &&
    t > 0
    ? b * r * t
    : 0
}

// A smaller size removes slots: the server refuses it when one of them is in use.
export const shrinks = (block, form) =>
  block.slots_count > 0 &&
  (Number(form.bays) < block.bays ||
    Number(form.rows) < block.rows ||
    Number(form.tiers) < block.tiers)

// ---- Slots ----
// One stack per bay and row, its tiers bottom up, with how many are blocked or occupied.
export function stacksOf(slots) {
  const bays = [...new Set(slots.map((s) => s.bay))].sort((a, b) => a - b)
  const rows = [...new Set(slots.map((s) => s.row_no))].sort((a, b) => a - b)
  const byKey = new Map()
  for (const s of slots) {
    const key = `${s.bay}-${s.row_no}`
    if (!byKey.has(key)) byKey.set(key, { bay: s.bay, row_no: s.row_no, slots: [] })
    byKey.get(key).slots.push(s)
  }
  for (const stack of byKey.values()) {
    stack.slots.sort((a, b) => a.tier - b.tier)
    stack.blocked = stack.slots.filter((s) => s.status === 'BLOCKED').length
    stack.occupied = stack.slots.filter((s) => s.occupied).length
    stack.state =
      stack.blocked === stack.slots.length ? 'BLOCKED' : stack.blocked ? 'PARTLY' : 'ACTIVE'
  }
  return { bays, rows, stack: (bay, row) => byKey.get(`${bay}-${row}`) ?? null }
}
