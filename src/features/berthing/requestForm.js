// The berthing request form of P-35 (FE-055), from port-api.yaml 1.30.0: POST /berthing-requests
// and PUT /berthing-requests/{id}, with the look-ups GET /vessel-types, GET /cargo-types and
// GET /vessels?imo_number=. A stored vessel is found by its IMO number and shown read-only: the
// API uses its stored particulars, but the `vessel` block is still required, so the form sends
// what it read. A new vessel is created from the block. A vessel type other than CONTAINER needs
// at least one cargo line and may not send a loading container count. An edit never changes the
// vessel and is possible only while the request is SUBMITTED or NEEDS_REVISION.
import { http } from '@/api/http'
import { fromLocalInput, toLocalInput } from '@/features/safety/safety'

async function all(path, params = {}) {
  const { data } = await http.get(path, { params: { per_page: 100, ...params } })
  return data.data ?? []
}

export const requestForms = Object.freeze({
  vesselTypes: () => all('/vessel-types'),
  // Only the types the terminal handles: a cargo line of any other type is refused.
  cargoTypes: (terminalId) => all('/cargo-types', terminalId ? { terminal_id: terminalId } : {}),
  async findVessel(imo) {
    return (await all('/vessels', { imo_number: imo }))[0] ?? null
  },
  async create(body) {
    return (await http.post('/berthing-requests', body)).data
  },
  async update(id, body) {
    return (await http.put(`/berthing-requests/${encodeURIComponent(id)}`, body)).data
  },
})

export const CONTAINER = 'CONTAINER'
export const OPERATIONS = Object.freeze(['DISCHARGE', 'LOAD'])
export const UNITS = Object.freeze(['TONNES', 'CUBIC_METRES', 'UNITS'])

// ---- IMO number: 7 digits, the last is the check digit (sum of digit x 7..2, mod 10). ----
export function imoValid(value) {
  const v = String(value ?? '').trim()
  if (!/^\d{7}$/.test(v)) return false
  const sum = [...v.slice(0, 6)].reduce((s, d, i) => s + Number(d) * (7 - i), 0)
  return sum % 10 === Number(v[6])
}
export const cleanImo = (value) =>
  String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/^IMO\s*/, '')

const blank = (v) => v == null || String(v).trim() === ''
const text = (v) => (v == null ? '' : String(v))
const num = (v) => (blank(v) ? null : Number(v))
const DECIMAL2 = /^\d+(\.\d{1,2})?$/
const DECIMAL3 = /^\d+(\.\d{1,3})?$/
const WHOLE = /^\d+$/
const LOCODE = /^[A-Z]{2}[A-Z2-9]{3}$/
const MAX_INT = 2147483647

function positive(value, max, pattern = DECIMAL2) {
  const v = String(value).trim()
  return pattern.test(v) && Number(v) > 0 && Number(v) <= max
}

// ---- Vessel (a new one; a stored one is read-only) ----
export function vesselForm(vessel) {
  return {
    name: vessel?.name ?? '',
    vessel_type_id: vessel?.vessel_type_id ?? '',
    loa: text(vessel?.loa),
    beam: text(vessel?.beam),
    max_draft: text(vessel?.max_draft),
    net_tonnage: text(vessel?.net_tonnage),
    moulded_depth: text(vessel?.moulded_depth),
    call_sign: vessel?.call_sign ?? '',
    flag_state: vessel?.flag_state ?? '',
  }
}

export function vesselErrors(form) {
  const errors = {}
  if (blank(form.name)) errors.name = 'validation.required'
  else if (form.name.trim().length > 120) errors.name = 'requestForm.errors.nameLength'
  if (blank(form.vessel_type_id)) errors.vessel_type_id = 'validation.required'
  for (const [field, max] of [
    ['loa', 99999.99],
    ['beam', 9999.99],
    ['max_draft', 999.99],
  ]) {
    if (blank(form[field])) errors[field] = 'validation.required'
    else if (!positive(form[field], max)) errors[field] = 'requestForm.errors.metres'
  }
  if (!errors.loa && !errors.beam && Number(form.beam) >= Number(form.loa))
    errors.beam = 'requestForm.errors.beamBelowLoa'
  if (
    !blank(form.net_tonnage) &&
    !(WHOLE.test(form.net_tonnage.trim()) && Number(form.net_tonnage) >= 1)
  )
    errors.net_tonnage = 'requestForm.errors.whole'
  if (!blank(form.moulded_depth) && !positive(form.moulded_depth, 999.99))
    errors.moulded_depth = 'requestForm.errors.metres'
  if (blank(form.call_sign)) errors.call_sign = 'validation.required'
  else if (form.call_sign.trim().length > 10) errors.call_sign = 'requestForm.errors.callSign'
  if (!blank(form.flag_state) && !/^[A-Z]{2}$/.test(form.flag_state.trim().toUpperCase()))
    errors.flag_state = 'requestForm.errors.flag'
  return errors
}

export function vesselBody(imo, form) {
  return {
    imo_number: imo,
    name: form.name.trim(),
    vessel_type_id: Number(form.vessel_type_id),
    loa: Number(form.loa),
    beam: Number(form.beam),
    max_draft: Number(form.max_draft),
    net_tonnage: num(form.net_tonnage),
    moulded_depth: num(form.moulded_depth),
    call_sign: form.call_sign.trim().toUpperCase(),
    flag_state: blank(form.flag_state) ? null : form.flag_state.trim().toUpperCase(),
  }
}

// The block sent for a stored vessel: what GET /vessels returned (the API ignores it).
export const storedVesselBody = (v) => ({
  imo_number: v.imo_number,
  name: v.name,
  vessel_type_id: v.vessel_type_id,
  loa: v.loa,
  beam: v.beam,
  max_draft: v.max_draft,
  net_tonnage: v.net_tonnage,
  moulded_depth: v.moulded_depth,
  call_sign: v.call_sign,
  flag_state: v.flag_state,
})

// ---- The call ----
export function requestForm(request) {
  return {
    requested_terminal_id: request?.requested_terminal_id ?? '',
    carrier_voyage_number: request?.carrier_voyage_number ?? '',
    requested_eta: toLocalInput(request?.requested_eta),
    arrival_draft: text(request?.arrival_draft),
    departure_draft: text(request?.departure_draft),
    previous_port: request?.previous_port ?? '',
    next_port: request?.next_port ?? '',
    block_coefficient: text(request?.block_coefficient),
    gross_tonnage: text(request?.gross_tonnage),
    deadweight_tonnes: text(request?.deadweight_tonnes),
    loading_container_count: text(request?.loading_container_count),
    egmsw_trip_number: request?.egmsw_trip_number ?? '',
    cargo: (request?.cargo ?? []).map((line) => ({
      cargo_type_id: line.cargo_type_id,
      operation: line.operation,
      quantity: String(line.quantity),
      quantity_unit: line.quantity_unit,
    })),
  }
}

export const emptyCargoLine = () => ({
  cargo_type_id: '',
  operation: 'DISCHARGE',
  quantity: '',
  quantity_unit: 'TONNES',
})

// `maxDraft` is the vessel's; `isContainer` follows its type (unknown: no cargo rule yet).
export function requestErrors(form, { maxDraft = null, isContainer = null } = {}) {
  const errors = {}
  if (blank(form.requested_terminal_id)) errors.requested_terminal_id = 'validation.required'
  if (blank(form.carrier_voyage_number)) errors.carrier_voyage_number = 'validation.required'
  else if (form.carrier_voyage_number.trim().length > 17)
    errors.carrier_voyage_number = 'requestForm.errors.voyage'
  if (blank(form.requested_eta)) errors.requested_eta = 'validation.required'
  else if (!fromLocalInput(form.requested_eta)) errors.requested_eta = 'validation.invalid'
  if (blank(form.arrival_draft)) errors.arrival_draft = 'validation.required'
  else if (!positive(form.arrival_draft, 999.99)) errors.arrival_draft = 'requestForm.errors.metres'
  else if (maxDraft != null && Number(form.arrival_draft) > Number(maxDraft))
    errors.arrival_draft = 'errors.berthing_requests.arrival_draft_exceeds_max'
  if (!blank(form.departure_draft) && !positive(form.departure_draft, 999.99))
    errors.departure_draft = 'requestForm.errors.metres'
  for (const field of ['previous_port', 'next_port'])
    if (!blank(form[field]) && !LOCODE.test(form[field].trim().toUpperCase()))
      errors[field] = 'requestForm.errors.locode'
  const bc = String(form.block_coefficient).trim()
  if (!bc) errors.block_coefficient = 'validation.required'
  else if (!DECIMAL3.test(bc) && !/^0?\.\d{1,3}$/.test(bc))
    errors.block_coefficient = 'requestForm.errors.blockCoefficient'
  else if (!(Number(bc) > 0.3 && Number(bc) < 1))
    errors.block_coefficient = 'requestForm.errors.blockCoefficient'
  for (const field of ['gross_tonnage', 'deadweight_tonnes']) {
    const v = String(form[field]).trim()
    if (!v) errors[field] = 'validation.required'
    else if (!WHOLE.test(v) || Number(v) < 1 || Number(v) > MAX_INT)
      errors[field] = 'requestForm.errors.whole'
  }
  if (isContainer && !blank(form.loading_container_count)) {
    const v = String(form.loading_container_count).trim()
    if (!WHOLE.test(v) || Number(v) > MAX_INT)
      errors.loading_container_count = 'requestForm.errors.count'
  }
  if (form.egmsw_trip_number.trim().length > 100)
    errors.egmsw_trip_number = 'requestForm.errors.trip'
  if (isContainer === false && !form.cargo.length)
    errors.cargo = 'errors.berthing_requests.cargo_required'
  const seen = new Set()
  form.cargo.forEach((line, i) => {
    if (blank(line.cargo_type_id)) errors[`cargo.${i}.cargo_type_id`] = 'validation.required'
    else {
      const key = `${line.cargo_type_id}-${line.operation}`
      if (seen.has(key))
        errors[`cargo.${i}.cargo_type_id`] = 'errors.berthing_requests.cargo_line_duplicate'
      seen.add(key)
    }
    const q = String(line.quantity).trim()
    if (!q) errors[`cargo.${i}.quantity`] = 'validation.required'
    else if (!positive(q, 999999999999.99))
      errors[`cargo.${i}.quantity`] = 'requestForm.errors.quantity'
  })
  return errors
}

// Without the vessel; a non-container vessel sends no container count.
export function requestBody(form, { isContainer }) {
  return {
    requested_terminal_id: Number(form.requested_terminal_id),
    carrier_voyage_number: form.carrier_voyage_number.trim().toUpperCase(),
    requested_eta: fromLocalInput(form.requested_eta),
    arrival_draft: Number(form.arrival_draft),
    departure_draft: num(form.departure_draft),
    previous_port: blank(form.previous_port) ? null : form.previous_port.trim().toUpperCase(),
    next_port: blank(form.next_port) ? null : form.next_port.trim().toUpperCase(),
    block_coefficient: Number(form.block_coefficient),
    gross_tonnage: Number(form.gross_tonnage),
    deadweight_tonnes: Number(form.deadweight_tonnes),
    ...(isContainer ? { loading_container_count: num(form.loading_container_count) } : {}),
    egmsw_trip_number: blank(form.egmsw_trip_number) ? null : form.egmsw_trip_number.trim(),
    cargo: form.cargo.map((line) => ({
      cargo_type_id: Number(line.cargo_type_id),
      operation: line.operation,
      quantity: Number(line.quantity),
      quantity_unit: line.quantity_unit,
    })),
  }
}
