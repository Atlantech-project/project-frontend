// Port profile and navigation channels for P-26 (FE-047), from port-api.yaml (Master data):
// GET /port-profile, PUT /port-profile/{id}; GET/POST /navigation-channels, PUT /{channel},
// POST /{channel}/activate|deactivate and PUT /{channel}/waypoints (the whole list, in order).
// Every write sends the `version` it read; a stale one answers 409 VERSION_CONFLICT.
import { http } from '@/api/http'
import {
  boundaryErrors,
  boundaryPoints,
  boundaryPolygon,
  coordinateErrors,
  isNumber,
  text,
} from '@/components/points/points'

export const PROFILE_PATH = '/port-profile'
export const CHANNELS_PATH = '/navigation-channels'

export const portProfileApi = Object.freeze({
  async get() {
    return (await http.get(PROFILE_PATH)).data
  },
  async update(id, body) {
    return (await http.put(`${PROFILE_PATH}/${id}`, body)).data
  },
})

export const channelsApi = Object.freeze({
  // A port has few channels; one page of 100 holds them all.
  async list() {
    const { data } = await http.get(CHANNELS_PATH, { params: { per_page: 100 } })
    return data.data ?? []
  },
  async create(body) {
    return (await http.post(CHANNELS_PATH, body)).data
  },
  async update(id, body) {
    return (await http.put(`${CHANNELS_PATH}/${id}`, body)).data
  },
  async setActive(id, active, version) {
    const action = active ? 'activate' : 'deactivate'
    return (await http.post(`${CHANNELS_PATH}/${id}/${action}`, { version })).data
  },
  async replaceWaypoints(id, waypoints, version) {
    return (await http.put(`${CHANNELS_PATH}/${id}/waypoints`, { waypoints, version })).data
  },
})

// ---- Form state. Inputs hold text; numbers are parsed when the form is checked or sent. ----

export function profileForm(profile) {
  return {
    name: text(profile?.name),
    timezone: text(profile?.timezone),
    latitude: text(profile?.latitude),
    longitude: text(profile?.longitude),
    boundary: boundaryPoints(profile?.boundary_coordinates),
  }
}

export function channelForm(channel) {
  return {
    name: text(channel?.name),
    depth: text(channel?.depth),
    width: text(channel?.width),
    depth_datum: text(channel?.depth_datum),
    speed_limit_knots: text(channel?.speed_limit_knots),
    waypoints: (channel?.waypoints ?? [])
      .toSorted((a, b) => a.sequence_order - b.sequence_order)
      .map((w) => ({
        label: text(w.label),
        latitude: text(w.latitude),
        longitude: text(w.longitude),
      })),
  }
}

// ---- Checks before sending (the server checks again). Values are i18n keys. ----

export function profileErrors(form) {
  const errors = {}
  if (!form.name.trim()) errors.name = 'validation.required'
  else if (form.name.trim().length > 150) errors.name = 'validation.max'
  if (!form.timezone.trim()) errors.timezone = 'validation.required'
  coordinateErrors(form, '', errors)
  boundaryErrors(form.boundary, errors)
  return errors
}

function positive(form, field, errors) {
  const value = String(form[field]).trim()
  if (!value) errors[field] = 'validation.required'
  else if (!isNumber(value)) errors[field] = 'validation.numeric'
  else if (Number(value) <= 0) errors[field] = 'portProfile.errors.positive'
}

export function channelErrors(form) {
  const errors = {}
  if (!form.name.trim()) errors.name = 'validation.required'
  else if (form.name.trim().length > 100) errors.name = 'validation.max'
  if (!form.depth_datum.trim()) errors.depth_datum = 'validation.required'
  else if (form.depth_datum.trim().length > 40) errors.depth_datum = 'validation.max'
  for (const field of ['depth', 'width', 'speed_limit_knots']) positive(form, field, errors)
  const seen = new Set()
  form.waypoints.forEach((point, i) => {
    const label = point.label.trim()
    if (!label) errors[`waypoints.${i}.label`] = 'validation.required'
    else if (label.length > 60) errors[`waypoints.${i}.label`] = 'validation.max'
    else if (seen.has(label.toLowerCase()))
      errors[`waypoints.${i}.label`] = 'portProfile.errors.labelTaken'
    seen.add(label.toLowerCase())
    coordinateErrors(point, `waypoints.${i}`, errors)
  })
  return errors
}

// ---- Request bodies ----

export function profileBody(form, version) {
  return {
    name: form.name.trim(),
    timezone: form.timezone.trim(),
    latitude: Number(form.latitude),
    longitude: Number(form.longitude),
    boundary_coordinates: boundaryPolygon(form.boundary),
    version,
  }
}

export function channelBody(form) {
  return {
    name: form.name.trim(),
    depth: Number(form.depth),
    width: Number(form.width),
    depth_datum: form.depth_datum.trim(),
    speed_limit_knots: Number(form.speed_limit_knots),
  }
}

export function waypointsBody(form) {
  return form.waypoints.map((w) => ({
    label: w.label.trim(),
    latitude: Number(w.latitude),
    longitude: Number(w.longitude),
  }))
}

// Has the user changed anything compared with what was loaded?
export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// IANA time zones the browser knows, for the time zone picker.
export function timeZones(current = '') {
  const zones =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  return current && !zones.includes(current) ? [current, ...zones] : zones
}
