// Pilot roster for P-43 (FE-066), from port-api.yaml (Master data): the pilots (GET/POST
// /pilots, PATCH /pilots/{id}, POST /pilots/{id}/activate|deactivate), their schedule
// (GET/POST /pilot-schedules, DELETE /pilot-schedules/{id}) on the port shifts (GET
// /port-shifts), and the rank limits (GET /pilot-rank-limits, PATCH /pilot-rank-limits/{rank}).
// The Pilotage Manager changes them; the Pilotage Officer reads them.
import { http } from '@/api/http'
import { createResource } from '@/api/resource'

const base = createResource('/pilots')

export const pilots = Object.freeze({
  ...base,
  async update(id, body) {
    return (await http.patch(`/pilots/${id}`, body)).data
  },
  async setActive(id, active, version) {
    const action = active ? 'activate' : 'deactivate'
    return (await http.post(`/pilots/${id}/${action}`, { version })).data
  },
})

export const SCHEDULES_PATH = '/pilot-schedules'
export const schedules = Object.freeze({
  path: SCHEDULES_PATH,
  // A range is at most 62 days; a port has a few pilots and shifts, so 3 pages of 100 hold it.
  async list(params) {
    const rows = []
    for (let page = 1; page <= 10; page += 1) {
      const { data } = await http.get(SCHEDULES_PATH, {
        params: { ...params, page, per_page: 100 },
      })
      rows.push(...(data.data ?? []))
      if (rows.length >= (data.meta?.total ?? 0) || !data.data?.length) break
    }
    return rows
  },
  async add(entries) {
    return (await http.post(SCHEDULES_PATH, { entries })).data.data ?? []
  },
  async remove(id) {
    await http.delete(`${SCHEDULES_PATH}/${id}`)
  },
})

export const RANK_LIMITS_PATH = '/pilot-rank-limits'
export const rankLimits = Object.freeze({
  path: RANK_LIMITS_PATH,
  async list() {
    const { data } = await http.get(RANK_LIMITS_PATH, { params: { per_page: 100 } })
    return data.data ?? []
  },
  async update(rank, maxVesselLoa, version) {
    const body = { max_vessel_loa: maxVesselLoa, version }
    return (await http.patch(`${RANK_LIMITS_PATH}/${rank}`, body)).data
  },
})

export async function listShifts() {
  const { data } = await http.get('/port-shifts', { params: { per_page: 100 } })
  return data.data ?? []
}

// FIRST is the most senior.
export const RANKS = Object.freeze(['FIRST', 'SECOND', 'THIRD'])
export const RANK_FILTERS = Object.freeze(['', ...RANKS])
export const STATUS_FILTERS = Object.freeze(['', 'active', 'inactive'])

// A port has a few dozen pilots: one page of 100 holds them all.
export function pilotParams({ q, rank, status }) {
  const params = { per_page: 100 }
  const search = q?.trim()
  if (search) params.q = search
  if (rank) params.pilot_rank = rank
  if (status === 'active') params.is_active = 1
  if (status === 'inactive') params.is_active = 0
  return params
}

// ---- Pilot form ----

// Username rule of CreateUserRequest: 3 to 50 of a-z, 0-9, dot, underscore, dash.
const USERNAME = /^[a-z0-9._-]{3,50}$/

export function pilotForm(pilot) {
  return {
    name: pilot?.name ?? '',
    username: pilot?.username ?? '',
    phone: pilot?.phone ?? '',
    pilot_rank: pilot?.pilot_rank ?? '',
  }
}

export function pilotErrors(form, { isNew }) {
  const errors = {}
  const name = form.name.trim()
  if (!name) errors.name = 'validation.required'
  else if (name.length > 120) errors.name = 'validation.max'
  if (isNew) {
    const username = form.username.trim().toLowerCase()
    if (!username) errors.username = 'validation.required'
    else if (!USERNAME.test(username)) errors.username = 'pilots.form.usernameRule'
  }
  if (form.phone.trim().length > 30) errors.phone = 'validation.max'
  if (!RANKS.includes(form.pilot_rank)) errors.pilot_rank = 'validation.required'
  return errors
}

export const createBody = (form) => ({
  name: form.name.trim(),
  username: form.username.trim().toLowerCase(),
  phone: form.phone.trim() || null,
  pilot_rank: form.pilot_rank,
})

export const updateBody = (form, version) => ({
  name: form.name.trim(),
  phone: form.phone.trim() || null,
  pilot_rank: form.pilot_rank,
  version,
})

// ---- Schedule ----

// YYYY-MM-DD of a Date in the browser's time zone (the port's, for the port's staff).
export function isoDate(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number)
  return isoDate(new Date(y, m - 1, d + days))
}

// Days from `from` to `to`, both included.
export function daysBetween(from, to) {
  const [a, b] = [from, to].map((iso) => {
    const [y, m, d] = iso.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  })
  return Math.round((b - a) / 86400000)
}

// The range the API accepts: `to` on or after `from`, less than 62 days later.
export function rangeError(from, to) {
  if (!from || !to) return 'validation.required'
  const span = daysBetween(from, to)
  if (span < 0) return 'pilots.schedule.errors.order'
  if (span >= 62) return 'pilots.schedule.errors.tooLong'
  return ''
}

export function scheduleParams({ from, to, pilot, shift }) {
  const params = { from, to }
  if (pilot) params.user_id = Number(pilot)
  if (shift) params.port_shift_id = Number(shift)
  return params
}

export function entryForm() {
  return { user_id: '', shift_date: '', port_shift_id: '', days: '1' }
}

export function entryErrors(form, today) {
  const errors = {}
  if (!form.user_id) errors.user_id = 'validation.required'
  if (!form.port_shift_id) errors.port_shift_id = 'validation.required'
  if (!form.shift_date) errors.shift_date = 'validation.required'
  else if (form.shift_date < today) errors.shift_date = 'errors.schedules.past_date'
  const days = Number(form.days)
  if (!Number.isInteger(days) || days < 1 || days > 31) errors.days = 'pilots.schedule.errors.days'
  return errors
}

// One entry per day, starting on shift_date: "the same shift for the next N days".
export function entriesBody(form) {
  return Array.from({ length: Number(form.days) }, (_, i) => ({
    user_id: Number(form.user_id),
    shift_date: addDays(form.shift_date, i),
    port_shift_id: Number(form.port_shift_id),
  }))
}

// "Morning · 06:00–14:00"
export const shiftLabel = (shift) =>
  shift ? `${shift.name ? `${shift.name} · ` : ''}${shift.start_time}–${shift.end_time}` : ''

// ---- Rank limits ----

const LOA = /^\d+(\.\d{1,2})?$/

// The input is text; empty means "no limit" (null).
export function limitError(text) {
  const value = String(text).trim()
  if (!value) return ''
  if (!LOA.test(value)) return 'pilots.ranks.errors.number'
  if (Number(value) <= 0 || Number(value) > 99999.99) return 'pilots.ranks.errors.range'
  return ''
}

export const limitValue = (text) => (String(text).trim() ? Number(text) : null)

// FIRST ≥ SECOND ≥ THIRD, null (no limit) counting as the largest.
export function limitsInOrder(values) {
  const size = (v) => (v == null ? Infinity : v)
  return RANKS.every((rank, i) => i === 0 || size(values[RANKS[i - 1]]) >= size(values[rank]))
}
