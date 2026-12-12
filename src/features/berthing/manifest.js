// Vessel and cargo data (FE-053 P-33): a request's vessel particulars (GET/PUT /vessels/{id})
// and the container manifest of its ACTIVE BAPLIE file (GET /berthing-requests/{id}/containers).
import { http } from '@/api/http'

// No vessel list in the API: one vessel is read and edited at a time.
export const VESSELS = '/vessels'
export async function getVessel(id) {
  const { data } = await http.get(`/vessels/${encodeURIComponent(id)}`)
  return data
}
export async function saveVessel(id, body) {
  const { data } = await http.put(`/vessels/${encodeURIComponent(id)}`, body)
  return data
}

export const PAGE_SIZE = 25
export const FULL_EMPTY_FILTERS = Object.freeze(['', 'FULL', 'EMPTY', 'MISSING'])

export async function containersOf(requestId, { q, fullEmpty, page = 1 } = {}) {
  const params = { page, per_page: PAGE_SIZE }
  const search = String(q ?? '').trim()
  if (search) params.q = search.toUpperCase()
  if (fullEmpty) params.full_empty = fullEmpty
  const { data } = await http.get(
    `/berthing-requests/${encodeURIComponent(requestId)}/containers`,
    {
      params,
    },
  )
  return { items: data.data ?? [], total: data.meta?.total ?? data.data?.length ?? 0 }
}

// A line is incomplete without full/empty or port of discharge (CT-12); it blocks customs approval.
export const isIncomplete = (line) => !line.full_empty || !line.port_of_discharge

// "010 / 02 / 82", the BAPLIE way of writing a bay, row and tier.
export function stowageOf({ bay, row, tier } = {}) {
  const part = (value, width) => (value == null ? '—' : String(value).padStart(width, '0'))
  return `${part(bay, 3)} / ${part(row, 2)} / ${part(tier, 2)}`
}

// The particulars a vessel needs before preliminary approval (the API's 422s).
export const NEEDED_FOR_APPROVAL = Object.freeze(['net_tonnage', 'moulded_depth'])
export const missingParticulars = (vessel) =>
  vessel ? NEEDED_FOR_APPROVAL.filter((field) => vessel[field] == null) : []

// The editable particulars; IMO number and vessel type stay as they are.
export const PARTICULARS = Object.freeze([
  'name',
  'call_sign',
  'flag_state',
  'loa',
  'beam',
  'max_draft',
  'net_tonnage',
  'moulded_depth',
])
const NUMBERS = new Set(['loa', 'beam', 'max_draft', 'net_tonnage', 'moulded_depth'])

export const particularsForm = (vessel) =>
  Object.fromEntries(
    PARTICULARS.map((field) => [field, vessel?.[field] == null ? '' : String(vessel[field])]),
  )

// Only what changed, with the version last read. Emptied optional numbers are sent as null.
export function particularsChanges(vessel, form) {
  const body = {}
  for (const field of PARTICULARS) {
    const text = String(form[field] ?? '').trim()
    const before = vessel?.[field] == null ? '' : String(vessel[field])
    if (text === before) continue
    if (NUMBERS.has(field)) body[field] = text === '' ? null : Number(text)
    else body[field] = field === 'flag_state' ? text.toUpperCase() || null : text
  }
  return body
}

// What the browser can check before the server: numbers, beam below LOA, a two-letter flag.
export function particularsErrors(form) {
  const errors = {}
  const number = (field) => Number(String(form[field]).trim())
  for (const field of NUMBERS) {
    const text = String(form[field] ?? '').trim()
    const required = ['loa', 'beam', 'max_draft'].includes(field)
    if (!text) {
      if (required) errors[field] = 'required'
    } else if (!Number.isFinite(number(field)) || number(field) <= 0) errors[field] = 'positive'
    else if (field === 'net_tonnage' && !Number.isInteger(number(field))) errors[field] = 'whole'
  }
  if (!errors.beam && !errors.loa && number('beam') >= number('loa')) errors.beam = 'beamBelowLoa'
  if (!String(form.name ?? '').trim()) errors.name = 'required'
  if (!String(form.call_sign ?? '').trim()) errors.call_sign = 'required'
  const flag = String(form.flag_state ?? '').trim()
  if (flag && !/^[A-Za-z]{2}$/.test(flag)) errors.flag_state = 'flag'
  return errors
}
