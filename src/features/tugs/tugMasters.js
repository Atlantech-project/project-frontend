// Tug masters for P-46 (FE-069), from port-api.yaml (Master data): GET/POST /tug-masters,
// PATCH /tug-masters/{id}, PUT /tug-masters/{id}/tugboat, POST /tug-masters/{id}/activate|deactivate,
// and their schedule (GET/POST /tug-master-schedules, DELETE /tug-master-schedules/{id}).
// The Tug Manager changes them (`tug-fleet.manage`); the Tug Officer reads them. One tug master
// per tug, one tug per tug master; deactivating clears the link and keeps the account.
import { http } from '@/api/http'
import { createResource } from '@/api/resource'

const base = createResource('/tug-masters')

export const tugMasters = Object.freeze({
  ...base,
  async update(id, body) {
    return (await http.patch(`/tug-masters/${id}`, body)).data
  },
  async setActive(id, active, version) {
    const action = active ? 'activate' : 'deactivate'
    return (await http.post(`/tug-masters/${id}/${action}`, { version })).data
  },
  // A tug id links or moves the tug master; null unlinks.
  async setTugboat(id, tugboatId, version) {
    return (await http.put(`/tug-masters/${id}/tugboat`, { tugboat_id: tugboatId, version })).data
  },
})

export const TUG_SCHEDULES_PATH = '/tug-master-schedules'
export const tugSchedules = Object.freeze({
  path: TUG_SCHEDULES_PATH,
  async list(params) {
    const rows = []
    for (let page = 1; page <= 10; page += 1) {
      const { data } = await http.get(TUG_SCHEDULES_PATH, {
        params: { ...params, page, per_page: 100 },
      })
      rows.push(...(data.data ?? []))
      if (rows.length >= (data.meta?.total ?? 0) || !data.data?.length) break
    }
    return rows
  },
  async add(entries) {
    return (await http.post(TUG_SCHEDULES_PATH, { entries })).data.data ?? []
  },
  async remove(id) {
    await http.delete(`${TUG_SCHEDULES_PATH}/${id}`)
  },
})

export const STATUS_FILTERS = Object.freeze(['', 'active', 'inactive'])
export const LINK_FILTERS = Object.freeze(['', 'linked', 'unlinked'])

// A port has a few dozen tug masters: one page of 100 holds them all.
export function masterParams({ q, status }) {
  const params = { per_page: 100 }
  const search = q?.trim()
  if (search) params.q = search
  if (status === 'active') params.is_active = 1
  if (status === 'inactive') params.is_active = 0
  return params
}

// The API filters by name and status only; linked/unlinked is filtered here.
export const byLink = (rows, link) =>
  link === 'linked'
    ? rows.filter((m) => m.tugboat)
    : link === 'unlinked'
      ? rows.filter((m) => !m.tugboat)
      : rows

// The tugs a tug master may be linked to: active tugs with no other tug master.
export const freeTugs = (tugs, master) =>
  tugs.filter(
    (tug) =>
      tug.status !== 'INACTIVE' && (!tug.tug_master || tug.tug_master.user_id === master?.id),
  )

// ---- Form ----

const USERNAME = /^[a-z0-9._-]{3,50}$/

export function masterForm(master) {
  return {
    name: master?.name ?? '',
    username: master?.username ?? '',
    phone: master?.phone ?? '',
    tugboat_id: master?.tugboat?.id ?? '',
  }
}

export function masterErrors(form, { isNew }) {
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
  return errors
}

export const createBody = (form) => ({
  name: form.name.trim(),
  username: form.username.trim().toLowerCase(),
  phone: form.phone.trim() || null,
  tugboat_id: form.tugboat_id ? Number(form.tugboat_id) : null,
})

export const updateBody = (form, version) => ({
  name: form.name.trim(),
  phone: form.phone.trim() || null,
  version,
})
