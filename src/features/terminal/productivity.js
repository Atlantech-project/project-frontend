// Productivity profiles for the P-48 tab (FE-073), from port-api.yaml: GET/POST
// /terminals/{t}/productivity-profiles and PUT .../{id}. The planning rate of a container
// terminal in moves per hour plus a fixed overhead, for a period of whole days (both included).
// A null vessel type is the terminal's default. Periods of the same vessel type may not share a
// day. A profile is never deleted: its period is closed with valid_to.
import { http } from '@/api/http'

export const profilesPath = (terminalId) => `/terminals/${terminalId}/productivity-profiles`

export const profiles = Object.freeze({
  async list(terminalId) {
    const { data } = await http.get(profilesPath(terminalId), { params: { per_page: 100 } })
    return data.data ?? []
  },
  async create(terminalId, body) {
    return (await http.post(profilesPath(terminalId), body)).data
  },
  async update(terminalId, id, body) {
    return (await http.put(`${profilesPath(terminalId)}/${id}`, body)).data
  },
})

// The only unit a container terminal accepts.
export const RATE_UNIT = 'MOVES_PER_HOUR'
const RATE = /^\d+(\.\d{1,2})?$/

// CURRENT, UPCOMING or ENDED on a given day (YYYY-MM-DD).
export function periodState(profile, today) {
  if (profile.valid_from > today) return 'UPCOMING'
  if (profile.valid_to && profile.valid_to < today) return 'ENDED'
  return 'CURRENT'
}

// Two periods share a day; an open end runs for ever.
export function overlaps(a, b) {
  const end = (p) => p.valid_to || '9999-12-31'
  return a.valid_from <= end(b) && b.valid_from <= end(a)
}

export function profileForm(profile) {
  return {
    productivity_rate: profile ? String(profile.productivity_rate) : '',
    fixed_overhead_minutes: profile ? String(profile.fixed_overhead_minutes) : '0',
    valid_from: profile?.valid_from ?? '',
    valid_to: profile?.valid_to ?? '',
  }
}

// `others` are the terminal's profiles; one with the same vessel type sharing a day is refused.
export function profileErrors(form, { vesselTypeId = null, others = [], selfId = null } = {}) {
  const errors = {}
  const rate = String(form.productivity_rate).trim()
  if (!rate) errors.productivity_rate = 'validation.required'
  else if (!RATE.test(rate) || Number(rate) <= 0)
    errors.productivity_rate = 'equipment.productivity.errors.rate'
  const overhead = String(form.fixed_overhead_minutes).trim()
  if (!/^\d+$/.test(overhead))
    errors.fixed_overhead_minutes = 'equipment.productivity.errors.overhead'
  if (!form.valid_from) errors.valid_from = 'validation.required'
  if (form.valid_from && form.valid_to && form.valid_to < form.valid_from)
    errors.valid_to = 'equipment.productivity.errors.order'
  if (!errors.valid_from && !errors.valid_to) {
    const period = { valid_from: form.valid_from, valid_to: form.valid_to || null }
    const clash = others.some(
      (p) => p.id !== selfId && (p.vessel_type_id ?? null) === vesselTypeId && overlaps(p, period),
    )
    if (clash) errors.valid_from = 'errors.productivity_profiles.overlap'
  }
  return errors
}

export const profileBody = (form) => ({
  productivity_rate: Number(form.productivity_rate),
  rate_unit: RATE_UNIT,
  fixed_overhead_minutes: Number(form.fixed_overhead_minutes),
  valid_from: form.valid_from,
  valid_to: form.valid_to || null,
})
