// Mock API for tests (FE-034), with MSW: the same paths, answers and problem+json errors
// (RFC 9457, `code` + `message_key`) as the backend, from in-memory data. Test use only:
// never imported by the app.
import { http, HttpResponse } from 'msw'
import {
  PORT,
  apiUserOf,
  profileOf,
  seedAuditLogs,
  seedChannels,
  seedDevices,
  seedPortProfile,
  seedTerminals,
  seedBerths,
  seedPortSettings,
  seedPortShifts,
  seedPilots,
  seedRankLimits,
  seedTugboats,
  seedBaplieFiles,
  seedBaplieIssues,
  seedManifest,
  seedTugMasters,
  seedCapabilityTypes,
  seedEquipment,
  seedProductivityProfiles,
  seedYard,
  seedYardZoneTypes,
  seedVesselTypes,
  seedCargoTypes,
  seedStoredVessels,
  seedBerthingRequests,
  seedPart1Results,
  seedRecommendations,
  seedPlans,
  seedUsers,
  seedConstraintTypes,
  seedSafetyConstraints,
  seedTideSets,
  seedImdgClasses,
  seedEquipmentCategories,
} from './fixtures'

const API = '*/api/v1'

// In-memory server state; resetMockDb() runs after every test.
export const db = {
  users: [],
  auditLogs: [],
  devices: [],
  portProfile: null,
  channels: [],
  terminals: [],
  berths: [],
  portSettings: [],
  portShifts: [],
  pilots: [],
  pilotSchedules: [],
  rankLimits: [],
  tugboats: [],
  tugMasters: [],
  tugSchedules: [],
  equipment: [],
  productivityProfiles: [],
  yard: { yards: [], zones: [], blocks: [], slots: [] },
  yardRunning: false,
  storedVessels: [],
  berthingRequests: [],
  part1Results: {},
  recommendations: {},
  plans: [],
  reviewed: [],
  regenerations: [],
  baplieFiles: [],
  baplieIssues: {},
  manifest: {},
  constraintTypes: [],
  safetyConstraints: [],
  tideSets: [],
  currentUserId: null,
}
export function resetMockDb() {
  db.users = seedUsers()
  db.auditLogs = seedAuditLogs()
  db.devices = seedDevices()
  db.portProfile = seedPortProfile()
  db.channels = seedChannels()
  db.terminals = seedTerminals()
  db.berths = seedBerths()
  db.portSettings = seedPortSettings()
  db.portShifts = seedPortShifts()
  db.pilots = seedPilots()
  db.pilotSchedules = []
  db.rankLimits = seedRankLimits()
  db.tugboats = seedTugboats()
  db.tugMasters = seedTugMasters()
  db.tugSchedules = []
  db.equipment = seedEquipment()
  db.productivityProfiles = seedProductivityProfiles()
  db.yard = seedYard()
  db.yardRunning = false
  db.storedVessels = seedStoredVessels()
  db.berthingRequests = seedBerthingRequests()
  db.part1Results = seedPart1Results()
  db.recommendations = seedRecommendations()
  db.plans = seedPlans()
  db.reviewed = []
  db.regenerations = []
  db.baplieFiles = seedBaplieFiles()
  db.baplieIssues = seedBaplieIssues()
  db.manifest = seedManifest()
  // Sea Dawn lacks the particulars needed before preliminary approval (P-33).
  for (const r of db.berthingRequests.filter((r) => r.vessel.id === 78))
    Object.assign(r.vessel, { net_tonnage: null, moulded_depth: null })
  db.constraintTypes = seedConstraintTypes()
  db.safetyConstraints = seedSafetyConstraints()
  db.tideSets = seedTideSets()
  db.currentUserId = null
}
resetMockDb()

const MESSAGE_KEYS = {
  UNAUTHENTICATED: 'errors.unauthenticated',
  ACCOUNT_DISABLED: 'errors.account_disabled',
  VALIDATION_FAILED: 'errors.validation_failed',
  VERSION_CONFLICT: 'errors.version_conflict',
  NOT_FOUND: 'errors.not_found',
  CONFLICT: 'errors.conflict',
}

export function problem(status, code, extra = {}) {
  return HttpResponse.json(
    {
      type: `https://atlantech.io/errors/${code.toLowerCase().replaceAll('_', '-')}`,
      title: code,
      status,
      code,
      message_key: MESSAGE_KEYS[code] ?? `errors.${code.toLowerCase()}`,
      detail: code,
      ...extra,
    },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

const currentUser = () => db.users.find((u) => u.id === db.currentUserId) ?? null

function newPasswordErrors({ current_password, new_password, new_password_confirmation }, user) {
  const errors = {}
  if (!current_password) errors.current_password = ['validation.required']
  else if (current_password !== user.password)
    errors.current_password = ['validation.current_password']
  if (!new_password) errors.new_password = ['validation.required']
  else if (new_password.length < 8) errors.new_password = ['validation.min']
  else if (!/\p{L}/u.test(new_password) || !/\p{N}/u.test(new_password))
    errors.new_password = ['validation.password']
  else if (new_password === current_password) errors.new_password = ['validation.different']
  else if (new_password !== new_password_confirmation)
    errors.new_password = ['validation.confirmed']
  return errors
}

export const handlers = [
  http.get('*/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),

  http.get(`${API}/system/info`, () => HttpResponse.json(PORT)),

  http.post(`${API}/auth/login`, async ({ request }) => {
    const { username, password } = await request.json()
    const user = db.users.find((u) => u.username === username)
    if (!user || user.password !== password) return problem(401, 'UNAUTHENTICATED')
    if (!user.active) return problem(403, 'ACCOUNT_DISABLED')
    db.currentUserId = user.id
    return HttpResponse.json(profileOf(user))
  }),

  http.get(`${API}/auth/me`, () => {
    const user = currentUser()
    return user ? HttpResponse.json(profileOf(user)) : problem(401, 'UNAUTHENTICATED')
  }),

  http.post(`${API}/auth/change-password`, async ({ request }) => {
    const user = currentUser()
    if (!user) return problem(401, 'UNAUTHENTICATED')
    const body = await request.json()
    const errors = newPasswordErrors(body, user)
    if (Object.keys(errors).length) return problem(422, 'VALIDATION_FAILED', { errors })
    user.password = body.new_password
    user.must_change_password = false
    return HttpResponse.json(profileOf(user))
  }),

  http.post(`${API}/auth/logout`, () => {
    db.currentUserId = null
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(`${API}/audit-logs`, ({ request }) => {
    if (!currentUser()) return problem(401, 'UNAUTHENTICATED')
    const query = new URL(request.url).searchParams
    const page = Number(query.get('page') ?? 1)
    const perPage = Number(query.get('per_page') ?? 20)
    let rows = db.auditLogs
    if (query.get('entity_type'))
      rows = rows.filter((r) => r.entity_type === query.get('entity_type'))
    if (query.get('action')) rows = rows.filter((r) => r.action === query.get('action'))
    if (query.get('from')) rows = rows.filter((r) => r.occurred_at >= query.get('from'))
    if (query.get('q')) {
      const text = query.get('q').toLowerCase()
      rows = rows.filter((r) =>
        [r.actor?.name, r.actor?.username].some((v) => v?.toLowerCase().includes(text)),
      )
    }
    return HttpResponse.json({
      data: rows.slice((page - 1) * perPage, page * perPage),
      meta: { page, per_page: perPage, total: rows.length },
    })
  }),

  ...usersHandlers(),
  ...devicesHandlers(),
  ...portProfileHandlers(),
  ...terminalsHandlers(),
  ...berthsHandlers(),
  ...settingsHandlers(),
  ...pilotsHandlers(),
  ...tugboatsHandlers(),
  ...tugMastersHandlers(),
  ...equipmentHandlers(),
  ...productivityHandlers(),
  ...yardHandlers(),
  ...requestFormHandlers(),
  ...entryWindowHandlers(),
  ...recommendationHandlers(),
  ...planHandlers(),
  ...berthingRequestsHandlers(),
  ...baplieHandlers(),
  ...vesselCargoHandlers(),
  ...safetyHandlers(),
]

// Signs a fixture user in without a login request, for tests that start signed in.
export function signInAs(username) {
  const user = db.users.find((u) => u.username === username)
  db.currentUserId = user.id
  return profileOf(user)
}

// /users (FE-045): the Port Admin's user management, with version tokens and the two 409s.
const TERMINAL_ROLES = ['TERMINAL_ADMIN', 'TERMINAL_OFFICER', 'TERMINAL_SUPERVISOR']
const bump = (user) => {
  const [, n = '0'] = (user.version ?? `v${user.id}-1`).split('-')
  user.version = `v${user.id}-${Number(n) + 1}`
}
const isLastAdmin = (user) =>
  user.role === 'PORT_GM' &&
  user.active &&
  db.users.filter((u) => u.role === 'PORT_GM' && u.active).length === 1

function usersHandlers() {
  const admin = () => {
    const me = currentUser()
    if (!me) return problem(401, 'UNAUTHENTICATED')
    if (me.role !== 'PORT_GM') return problem(403, 'FORBIDDEN')
    return null
  }
  const find = (params) => db.users.find((u) => u.id === Number(params.user))
  // Checks shared by the writes: signed in as Port Admin, the user exists, the version is current.
  async function write(request, params, { versioned = true } = {}) {
    const refused = admin()
    if (refused) return { refused }
    const user = find(params)
    if (!user) return { refused: problem(404, 'NOT_FOUND') }
    const body = await request.json().catch(() => ({}))
    if (versioned && body.version !== apiUserOf(user).version)
      return {
        refused: problem(409, 'VERSION_CONFLICT', {
          current: { id: user.id, version: apiUserOf(user).version },
        }),
      }
    return { user, body }
  }

  return [
    http.get(`${API}/users`, ({ request }) => {
      const refused = admin()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      const page = Number(query.get('page') ?? 1)
      const perPage = Number(query.get('per_page') ?? 25)
      let rows = [...db.users].sort((a, b) => a.name.localeCompare(b.name))
      if (query.has('is_active'))
        rows = rows.filter((u) => u.active === (query.get('is_active') === '1'))
      if (query.get('q')) {
        const text = query.get('q').toLowerCase()
        rows = rows.filter((u) => [u.name, u.username].some((v) => v.toLowerCase().includes(text)))
      }
      // Role and terminal are those of the active role.
      let shown = rows.map((u) => apiUserOf(u))
      if (query.get('role')) shown = shown.filter((u) => u.active_role?.role === query.get('role'))
      if (query.get('terminal_id'))
        shown = shown.filter((u) => u.active_role?.terminal_id === Number(query.get('terminal_id')))
      return HttpResponse.json({
        data: shown.slice((page - 1) * perPage, page * perPage),
        meta: { page, per_page: perPage, total: shown.length },
      })
    }),

    http.get(`${API}/users/:user`, ({ params }) => {
      const refused = admin()
      if (refused) return refused
      const user = find(params)
      return user
        ? HttpResponse.json(apiUserOf(user, { history: true }))
        : problem(404, 'NOT_FOUND')
    }),

    http.post(`${API}/users`, async ({ request }) => {
      const refused = admin()
      if (refused) return refused
      const { name, username } = await request.json()
      const errors = {}
      if (!name) errors.name = ['validation.required']
      if (!username) errors.username = ['validation.required']
      else if (db.users.some((u) => u.username === username))
        errors.username = ['validation.unique']
      if (Object.keys(errors).length) return problem(422, 'VALIDATION_FAILED', { errors })
      const user = {
        id: Math.max(...db.users.map((u) => u.id)) + 1,
        username,
        name,
        role: null,
        terminal_ids: [],
        must_change_password: true,
        password: 'OneTime-Pass-2026-xyz',
        active: true,
      }
      db.users.push(user)
      return HttpResponse.json(
        { ...apiUserOf(user), one_time_password: user.password },
        { status: 201 },
      )
    }),

    http.post(`${API}/users/:user/deactivate`, async ({ request, params }) => {
      const { refused, user } = await write(request, params)
      if (refused) return refused
      if (user.id === db.currentUserId || isLastAdmin(user)) return problem(409, 'CONFLICT')
      if (user.active) {
        user.active = false
        bump(user)
      }
      return HttpResponse.json(apiUserOf(user))
    }),

    http.post(`${API}/users/:user/activate`, async ({ request, params }) => {
      const { refused, user } = await write(request, params)
      if (refused) return refused
      if (!user.active) {
        user.active = true
        bump(user)
      }
      return HttpResponse.json(apiUserOf(user))
    }),

    http.post(`${API}/users/:user/roles`, async ({ request, params }) => {
      const { refused, user, body } = await write(request, params)
      if (refused) return refused
      const terminal = TERMINAL_ROLES.includes(body.role)
      if (terminal !== (body.terminal_id != null))
        return problem(422, 'VALIDATION_FAILED', {
          errors: { terminal_id: [terminal ? 'validation.required' : 'validation.prohibited'] },
        })
      if (body.role !== 'PORT_GM' && isLastAdmin(user)) return problem(409, 'CONFLICT')
      if (user.role)
        user.past_roles = [
          { ...apiUserOf(user).active_role, active_to: '2026-11-23T10:00:00Z' },
          ...(user.past_roles ?? []),
        ]
      user.role = body.role
      user.terminal_ids = terminal ? [body.terminal_id] : []
      user.role_from = '2026-11-23T10:00:00Z'
      bump(user)
      return HttpResponse.json(apiUserOf(user, { history: true }))
    }),

    http.post(`${API}/users/:user/roles/end`, async ({ request, params }) => {
      const { refused, user } = await write(request, params)
      if (refused) return refused
      if (isLastAdmin(user)) return problem(409, 'CONFLICT')
      if (user.role) {
        user.past_roles = [
          { ...apiUserOf(user).active_role, active_to: '2026-11-23T10:00:00Z' },
          ...(user.past_roles ?? []),
        ]
        user.role = null
        user.terminal_ids = []
        bump(user)
      }
      return HttpResponse.json(apiUserOf(user, { history: true }))
    }),
  ]
}

// /users/{user}/devices (FE-046): list, revoke, restore and revoke-all, newest first.
function devicesHandlers() {
  const guard = (params) => {
    const me = currentUser()
    if (!me) return { refused: problem(401, 'UNAUTHENTICATED') }
    if (me.role !== 'PORT_GM') return { refused: problem(403, 'FORBIDDEN') }
    const user = db.users.find((u) => u.id === Number(params.user))
    if (!user) return { refused: problem(404, 'NOT_FOUND') }
    const device = params.device
      ? db.devices.find((d) => d.id === Number(params.device) && d.user_id === user.id)
      : null
    if (params.device && !device) return { refused: problem(404, 'NOT_FOUND') }
    return { user, device }
  }
  const shape = (device) =>
    Object.fromEntries(Object.entries(device).filter(([k]) => k !== 'user_id'))
  const NOW = '2026-11-23T12:00:00Z'

  return [
    http.get(`${API}/users/:user/devices`, ({ request, params }) => {
      const { refused, user } = guard(params)
      if (refused) return refused
      const query = new URL(request.url).searchParams
      const page = Number(query.get('page') ?? 1)
      const perPage = Number(query.get('per_page') ?? 25)
      const rows = db.devices.filter((d) => d.user_id === user.id).sort((a, b) => b.id - a.id)
      return HttpResponse.json({
        data: rows.slice((page - 1) * perPage, page * perPage).map(shape),
        meta: { page, per_page: perPage, total: rows.length },
      })
    }),

    http.post(`${API}/users/:user/devices/revoke-all`, ({ params }) => {
      const { refused, user } = guard(params)
      if (refused) return refused
      const live = db.devices.filter((d) => d.user_id === user.id && !d.revoked_at)
      const tokens = live.reduce((sum, d) => sum + d.live_token_count, 0)
      live.forEach((d) => Object.assign(d, { revoked_at: NOW, live_token_count: 0 }))
      return HttpResponse.json({ devices_revoked: live.length, tokens_revoked: tokens })
    }),

    http.post(`${API}/users/:user/devices/:device/revoke`, ({ params }) => {
      const { refused, device } = guard(params)
      if (refused) return refused
      if (!device.revoked_at)
        Object.assign(device, { revoked_at: NOW, live_token_count: 0, has_push_token: false })
      return HttpResponse.json(shape(device))
    }),

    http.post(`${API}/users/:user/devices/:device/restore`, ({ params }) => {
      const { refused, device } = guard(params)
      if (refused) return refused
      device.revoked_at = null
      return HttpResponse.json(shape(device))
    }),
  ]
}

// /port-profile and /navigation-channels (FE-047): read with port-state.read, written by the
// Port Admin with the version token. Versions move on every change.
function portProfileHandlers() {
  let tick = 0
  const nextVersion = () => `2026-12-04T10:00:${String(++tick).padStart(2, '0')}.000000Z`
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const admin = () =>
    signedIn() ?? (currentUser().role === 'PORT_GM' ? null : problem(403, 'FORBIDDEN'))
  const stale = (record, body) =>
    body.version !== record.version
      ? problem(409, 'VERSION_CONFLICT', { current: { id: record.id, version: record.version } })
      : null
  const channel = (params) => db.channels.find((c) => c.id === Number(params.channel))
  const positive = (body, errors, fields) =>
    fields.forEach((f) => {
      if (f in body && !(Number(body[f]) > 0)) errors[f] = ['validation.min']
    })

  return [
    http.get(`${API}/port-profile`, () => signedIn() ?? HttpResponse.json(db.portProfile)),

    http.put(`${API}/port-profile/:id`, async ({ request, params }) => {
      const refused = admin()
      if (refused) return refused
      if (Number(params.id) !== db.portProfile.id) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      const conflict = stale(db.portProfile, body)
      if (conflict) return conflict
      if ('name' in body && !body.name)
        return problem(422, 'VALIDATION_FAILED', { errors: { name: ['validation.required'] } })
      const { version, ...fields } = body // eslint-disable-line no-unused-vars
      Object.assign(db.portProfile, fields, { version: nextVersion() })
      return HttpResponse.json(db.portProfile)
    }),

    http.get(`${API}/navigation-channels`, () => {
      const refused = signedIn()
      if (refused) return refused
      const rows = [...db.channels].sort((a, b) => a.name.localeCompare(b.name))
      return HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
    }),

    http.post(`${API}/navigation-channels`, async ({ request }) => {
      const refused = admin()
      if (refused) return refused
      const body = await request.json()
      const errors = {}
      for (const f of ['name', 'depth', 'depth_datum', 'width', 'speed_limit_knots'])
        if (body[f] == null || body[f] === '') errors[f] = ['validation.required']
      positive(body, errors, ['depth', 'width', 'speed_limit_knots'])
      if (Object.keys(errors).length) return problem(422, 'VALIDATION_FAILED', { errors })
      const record = {
        id: Math.max(0, ...db.channels.map((c) => c.id)) + 1,
        ...body,
        is_active: true,
        waypoints: [],
        version: nextVersion(),
      }
      db.channels.push(record)
      return HttpResponse.json(record, { status: 201 })
    }),

    http.put(`${API}/navigation-channels/:channel`, async ({ request, params }) => {
      const refused = admin()
      if (refused) return refused
      const record = channel(params)
      if (!record) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      const conflict = stale(record, body)
      if (conflict) return conflict
      const errors = {}
      positive(body, errors, ['depth', 'width', 'speed_limit_knots'])
      if (Object.keys(errors).length) return problem(422, 'VALIDATION_FAILED', { errors })
      const { version, ...fields } = body // eslint-disable-line no-unused-vars
      Object.assign(record, fields, { version: nextVersion() })
      return HttpResponse.json(record)
    }),

    ...['activate', 'deactivate'].map((action) =>
      http.post(`${API}/navigation-channels/:channel/${action}`, async ({ request, params }) => {
        const refused = admin()
        if (refused) return refused
        const record = channel(params)
        if (!record) return problem(404, 'NOT_FOUND')
        const conflict = stale(record, await request.json())
        if (conflict) return conflict
        const active = action === 'activate'
        if (record.is_active !== active)
          Object.assign(record, { is_active: active, version: nextVersion() })
        return HttpResponse.json(record)
      }),
    ),

    http.put(`${API}/navigation-channels/:channel/waypoints`, async ({ request, params }) => {
      const refused = admin()
      if (refused) return refused
      const record = channel(params)
      if (!record) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      const conflict = stale(record, body)
      if (conflict) return conflict
      record.waypoints = body.waypoints.map((w, i) => ({ sequence_order: i + 1, ...w }))
      record.version = nextVersion()
      return HttpResponse.json(record)
    }),
  ]
}

// /terminals (FE-048): list (with berths_count, no berths), detail, create, update, activate,
// deactivate. Code and name are unique; code and type can't change.
function terminalsHandlers() {
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const admin = () =>
    signedIn() ?? (currentUser().role === 'PORT_GM' ? null : problem(403, 'FORBIDDEN'))
  const find = (params) => db.terminals.find((t) => t.id === Number(params.terminal))
  const listRow = ({ berths, ...row }) => ({ ...row, berths_count: berths.length })
  const bumpVersion = (t) => {
    const [, n] = t.version.split('-')
    t.version = `t${t.id}-${Number(n) + 1}`
  }
  const taken = (field, value, id) =>
    db.terminals.some((t) => t.id !== id && t[field].toLowerCase() === String(value).toLowerCase())

  async function write(request, params) {
    const refused = admin()
    if (refused) return { refused }
    const terminal = find(params)
    if (!terminal) return { refused: problem(404, 'NOT_FOUND') }
    const body = await request.json()
    if (body.version !== terminal.version)
      return {
        refused: problem(409, 'VERSION_CONFLICT', {
          current: { id: terminal.id, version: terminal.version },
        }),
      }
    return { terminal, body }
  }

  return [
    http.get(`${API}/terminals`, ({ request }) => {
      const refused = signedIn()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      let rows = [...db.terminals].sort((a, b) => a.code.localeCompare(b.code))
      if (query.get('terminal_type'))
        rows = rows.filter((t) => t.terminal_type === query.get('terminal_type'))
      if (query.has('is_active'))
        rows = rows.filter((t) => t.is_active === (query.get('is_active') === '1'))
      if (query.get('q')) {
        const text = query.get('q').toLowerCase()
        rows = rows.filter((t) => [t.code, t.name].some((v) => v.toLowerCase().includes(text)))
      }
      return HttpResponse.json({
        data: rows.map(listRow),
        meta: { page: 1, per_page: 100, total: rows.length },
      })
    }),

    http.get(`${API}/terminals/:terminal`, ({ params }) => {
      const refused = signedIn()
      if (refused) return refused
      const terminal = find(params)
      return terminal ? HttpResponse.json(terminal) : problem(404, 'NOT_FOUND')
    }),

    http.post(`${API}/terminals`, async ({ request }) => {
      const refused = admin()
      if (refused) return refused
      const body = await request.json()
      const errors = {}
      for (const f of ['code', 'name', 'terminal_type'])
        if (!body[f]) errors[f] = ['validation.required']
      if (body.code && taken('code', body.code)) errors.code = ['validation.unique']
      if (body.name && taken('name', body.name)) errors.name = ['validation.unique']
      if (Object.keys(errors).length) return problem(422, 'VALIDATION_FAILED', { errors })
      const terminal = {
        id: Math.max(0, ...db.terminals.map((t) => t.id)) + 1,
        code: body.code,
        name: body.name,
        terminal_type: body.terminal_type,
        boundary_coordinates: body.boundary_coordinates ?? null,
        is_active: true,
        berths: [],
      }
      terminal.version = `t${terminal.id}-1`
      db.terminals.push(terminal)
      return HttpResponse.json(terminal, { status: 201 })
    }),

    http.put(`${API}/terminals/:terminal`, async ({ request, params }) => {
      const { refused, terminal, body } = await write(request, params)
      if (refused) return refused
      for (const f of ['code', 'terminal_type', 'is_active'])
        if (f in body)
          return problem(422, 'VALIDATION_FAILED', { errors: { [f]: ['validation.prohibited'] } })
      if ('name' in body && taken('name', body.name, terminal.id))
        return problem(422, 'VALIDATION_FAILED', { errors: { name: ['validation.unique'] } })
      if ('name' in body) terminal.name = body.name
      if ('boundary_coordinates' in body) terminal.boundary_coordinates = body.boundary_coordinates
      bumpVersion(terminal)
      return HttpResponse.json(terminal)
    }),

    ...['activate', 'deactivate'].map((action) =>
      http.post(`${API}/terminals/:terminal/${action}`, async ({ request, params }) => {
        const { refused, terminal } = await write(request, params)
        if (refused) return refused
        const active = action === 'activate'
        if (terminal.is_active !== active) {
          terminal.is_active = active
          bumpVersion(terminal)
        }
        return HttpResponse.json(terminal)
      }),
    ),
  ]
}

// /berths (FE-049): list (filters status, terminal_id, q), detail, create, update and the
// activate / maintenance / deactivate actions. Code is unique and fixed; status only changes
// through the actions; new links must be to active terminals; the datum must be the channels'.
function berthsHandlers() {
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const admin = () =>
    signedIn() ?? (currentUser().role === 'PORT_GM' ? null : problem(403, 'FORBIDDEN'))
  const find = (params) => db.berths.find((b) => b.id === Number(params.berth))
  const bumpVersion = (b) => {
    const [, n] = b.version.split('-')
    b.version = `b${b.id}-${Number(n) + 1}`
  }
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const link = (t) => ({
    id: t.id,
    code: t.code,
    name: t.name,
    terminal_type: t.terminal_type,
    is_active: t.is_active,
  })

  // Rules both create and update check; `berth` is the stored one on update.
  function rules(body, berth) {
    const errors = {}
    const length = body.length ?? berth?.length
    const loa = body.max_vessel_loa ?? berth?.max_vessel_loa
    if (loa != null && length != null && loa > length)
      errors.max_vessel_loa = ['errors.berths.loa_exceeds_length']
    if ('depth_datum' in body) {
      const datums = db.channels.filter((c) => c.is_active).map((c) => c.depth_datum)
      if (datums.some((d) => d !== body.depth_datum))
        errors.depth_datum = ['errors.berths.datum_mismatch']
    }
    if ('terminal_ids' in body) {
      const ids = body.terminal_ids ?? []
      const old = new Set((berth?.terminals ?? []).map((t) => t.id))
      if (!ids.length) errors.terminal_ids = ['validation.required']
      for (const id of ids) {
        const terminal = db.terminals.find((t) => t.id === id)
        if (!terminal) errors.terminal_ids = ['validation.exists']
        else if (!terminal.is_active && !old.has(id))
          errors.terminal_ids = ['errors.berths.terminal_inactive']
      }
    }
    return errors
  }
  const terminalsOf = (ids) => ids.map((id) => link(db.terminals.find((t) => t.id === id)))

  async function write(request, params) {
    const refused = admin()
    if (refused) return { refused }
    const berth = find(params)
    if (!berth) return { refused: problem(404, 'NOT_FOUND') }
    const body = await request.json()
    if (body.version !== berth.version)
      return {
        refused: problem(409, 'VERSION_CONFLICT', {
          current: { id: berth.id, version: berth.version },
        }),
      }
    return { berth, body }
  }

  return [
    http.get(`${API}/berths`, ({ request }) => {
      const refused = signedIn()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      let rows = [...db.berths].sort((a, b) => a.code.localeCompare(b.code))
      if (query.get('status')) rows = rows.filter((b) => b.status === query.get('status'))
      if (query.get('terminal_id'))
        rows = rows.filter((b) =>
          b.terminals.some((t) => t.id === Number(query.get('terminal_id'))),
        )
      if (query.get('q')) {
        const text = query.get('q').toLowerCase()
        rows = rows.filter((b) =>
          [b.code, b.name ?? ''].some((v) => v.toLowerCase().includes(text)),
        )
      }
      return HttpResponse.json({
        data: rows,
        meta: { page: 1, per_page: 100, total: rows.length },
      })
    }),

    http.get(`${API}/berths/:berth`, ({ params }) => {
      const refused = signedIn()
      if (refused) return refused
      const berth = find(params)
      return berth ? HttpResponse.json(berth) : problem(404, 'NOT_FOUND')
    }),

    http.post(`${API}/berths`, async ({ request }) => {
      const refused = admin()
      if (refused) return refused
      const body = await request.json()
      const errors = {}
      for (const f of ['code', 'length', 'water_depth', 'depth_datum', 'max_vessel_loa'])
        if (body[f] == null || body[f] === '') errors[f] = ['validation.required']
      if (!('terminal_ids' in body)) errors.terminal_ids = ['validation.required']
      if (body.code && db.berths.some((b) => b.code.toLowerCase() === body.code.toLowerCase()))
        errors.code = ['validation.unique']
      Object.assign(errors, rules(body, null))
      if (Object.keys(errors).length) return invalid(errors)
      const berth = {
        id: Math.max(0, ...db.berths.map((b) => b.id)) + 1,
        code: body.code,
        name: body.name ?? null,
        length: body.length,
        water_depth: body.water_depth,
        depth_datum: body.depth_datum,
        max_vessel_loa: body.max_vessel_loa,
        status: 'ACTIVE',
        latitude: body.latitude ?? null,
        longitude: body.longitude ?? null,
        terminals: terminalsOf(body.terminal_ids),
      }
      berth.version = `b${berth.id}-1`
      db.berths.push(berth)
      return HttpResponse.json(berth, { status: 201 })
    }),

    http.put(`${API}/berths/:berth`, async ({ request, params }) => {
      const { refused, berth, body } = await write(request, params)
      if (refused) return refused
      for (const f of ['code', 'status'])
        if (f in body) return invalid({ [f]: ['validation.prohibited'] })
      const errors = rules(body, berth)
      if (Object.keys(errors).length) return invalid(errors)
      for (const f of [
        'name',
        'length',
        'water_depth',
        'depth_datum',
        'max_vessel_loa',
        'latitude',
        'longitude',
      ])
        if (f in body) berth[f] = body[f]
      if ('terminal_ids' in body) berth.terminals = terminalsOf(body.terminal_ids)
      bumpVersion(berth)
      return HttpResponse.json(berth)
    }),

    ...[
      ['activate', 'ACTIVE'],
      ['maintenance', 'MAINTENANCE'],
      ['deactivate', 'INACTIVE'],
    ].map(([action, status]) =>
      http.post(`${API}/berths/:berth/${action}`, async ({ request, params }) => {
        const { refused, berth } = await write(request, params)
        if (refused) return refused
        if (berth.status !== status) {
          berth.status = status
          bumpVersion(berth)
        }
        return HttpResponse.json(berth)
      }),
    ),
  ]
}

// /port-settings and /port-shifts (FE-051). A setting changes only its value, within its type
// and limits; active shifts never overlap.
function settingsHandlers() {
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const admin = () =>
    signedIn() ?? (currentUser().role === 'PORT_GM' ? null : problem(403, 'FORBIDDEN'))
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const bump = (record, prefix) => {
    const n = Number(record.version.split('-').at(-1)) + 1
    record.version = `${prefix}-${n}`
  }
  const conflictWith = (record, id) =>
    problem(409, 'VERSION_CONFLICT', { current: { id, version: record.version } })

  function settingRefusal(setting, value) {
    const type = setting.value_type
    const ok = {
      INT: Number.isInteger(value) || /^-?\d+$/.test(String(value)),
      DECIMAL: typeof value === 'number' || /^-?\d+(\.\d{1,6})?$/.test(String(value)),
      BOOL: typeof value === 'boolean',
      STRING: typeof value === 'string' && value !== '',
      JSON: !!value && typeof value === 'object',
    }[type]
    if (!ok) return `invalid_${type.toLowerCase()}`
    if (type === 'INT' || type === 'DECIMAL') {
      if (setting.min != null && Number(value) < setting.min) return 'below_min'
      if (setting.max != null && Number(value) > setting.max) return 'above_max'
    }
    if (setting.setting_key === 'min_app_version' && !/^\d+\.\d+\.\d+$/.test(value))
      return 'app_version_format'
    return null
  }

  // Minutes of the day an active shift covers, as [start, end) ranges (split at midnight).
  const ranges = ({ start_time, end_time }) => {
    const m = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
    const [a, b] = [m(start_time), m(end_time)]
    return a < b
      ? [[a, b]]
      : [
          [a, 1440],
          [0, b],
        ]
  }
  const overlaps = (shift, others) =>
    others.some((o) => ranges(shift).some(([a, b]) => ranges(o).some(([c, d]) => a < d && c < b)))
  function shiftRefusal(shift, id) {
    if (shift.start_time === shift.end_time) return invalid({ end_time: ['validation.different'] })
    const others = db.portShifts.filter((s) => s.id !== id && s.is_active)
    if (shift.is_active && overlaps(shift, others))
      return invalid({ start_time: ['errors.port_shifts.overlap'] })
    if (db.portShifts.some((s) => s.id !== id && s.code === shift.code))
      return invalid({ code: ['validation.unique'] })
    return null
  }

  return [
    http.get(`${API}/port-settings`, () => {
      const refused = admin()
      if (refused) return refused
      const rows = [...db.portSettings].sort((a, b) => a.setting_key.localeCompare(b.setting_key))
      return HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
    }),

    http.put(`${API}/port-settings/:key`, async ({ request, params }) => {
      const refused = admin()
      if (refused) return refused
      const setting = db.portSettings.find((s) => s.setting_key === params.key)
      if (!setting) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== setting.version) return conflictWith(setting, setting.setting_key)
      const reason = settingRefusal(setting, body.value)
      if (reason) return invalid({ value: [`errors.port_settings.${reason}`] })
      const value =
        setting.value_type === 'INT' || setting.value_type === 'DECIMAL'
          ? Number(body.value)
          : body.value
      if (JSON.stringify(value) !== JSON.stringify(setting.value)) {
        setting.value = value
        setting.updated_by = db.currentUserId
        bump(setting, setting.setting_key)
      }
      return HttpResponse.json(setting)
    }),

    http.get(`${API}/port-shifts`, () => {
      const refused = signedIn()
      if (refused) return refused
      const rows = [...db.portShifts].sort((a, b) => a.start_time.localeCompare(b.start_time))
      return HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
    }),

    http.post(`${API}/port-shifts`, async ({ request }) => {
      const refused = admin()
      if (refused) return refused
      const body = await request.json()
      const shift = {
        id: Math.max(0, ...db.portShifts.map((s) => s.id)) + 1,
        code: body.code,
        name: body.name,
        start_time: body.start_time,
        end_time: body.end_time,
        is_active: body.is_active ?? true,
      }
      const refusal = shiftRefusal(shift, shift.id)
      if (refusal) return refusal
      shift.ends_next_day = shift.end_time < shift.start_time
      shift.version = `s${shift.id}-1`
      db.portShifts.push(shift)
      return HttpResponse.json(shift, { status: 201 })
    }),

    http.patch(`${API}/port-shifts/:id`, async ({ request, params }) => {
      const refused = admin()
      if (refused) return refused
      const shift = db.portShifts.find((s) => s.id === Number(params.id))
      if (!shift) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== shift.version) return conflictWith(shift, shift.id)
      const next = { ...shift }
      for (const f of ['code', 'name', 'start_time', 'end_time', 'is_active'])
        if (f in body) next[f] = body[f]
      const refusal = shiftRefusal(next, shift.id)
      if (refusal) return refusal
      Object.assign(shift, next, { ends_next_day: next.end_time < next.start_time })
      bump(shift, `s${shift.id}`)
      return HttpResponse.json(shift)
    }),
  ]
}

// /pilots, /pilot-schedules and /pilot-rank-limits (FE-066). The Pilotage Manager changes them;
// any signed-in user reads them. Schedule dates are compared as YYYY-MM-DD strings.
function pilotsHandlers() {
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const manager = () =>
    signedIn() ?? (currentUser().role === 'PILOTAGE_MANAGER' ? null : problem(403, 'FORBIDDEN'))
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const bump = (record, prefix) => {
    record.version = `${prefix}-${Number(record.version.split('-').at(-1)) + 1}`
  }
  const stale = (record, id) =>
    problem(409, 'VERSION_CONFLICT', { current: { id, version: record.version } })
  const find = (params) => db.pilots.find((p) => p.id === Number(params.pilot))
  const pad = (n) => String(n).padStart(2, '0')
  const today = () => {
    const d = new Date()
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  const RANKS = ['FIRST', 'SECOND', 'THIRD']
  const page = (rows) =>
    HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })

  return [
    http.get(`${API}/pilots`, ({ request }) => {
      const refused = signedIn()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      let rows = [...db.pilots].sort((a, b) => a.name.localeCompare(b.name))
      if (query.get('pilot_rank'))
        rows = rows.filter((p) => p.pilot_rank === query.get('pilot_rank'))
      if (query.has('is_active'))
        rows = rows.filter((p) => p.is_active === ['1', 'true'].includes(query.get('is_active')))
      if (query.get('q')) {
        const text = query.get('q').toLowerCase()
        rows = rows.filter((p) => [p.name, p.username].some((v) => v.toLowerCase().includes(text)))
      }
      return page(rows)
    }),

    http.post(`${API}/pilots`, async ({ request }) => {
      const refused = manager()
      if (refused) return refused
      const body = await request.json()
      const errors = {}
      if (!body.name) errors.name = ['validation.required']
      if (!body.username) errors.username = ['validation.required']
      if (!RANKS.includes(body.pilot_rank)) errors.pilot_rank = ['validation.required']
      const taken = [...db.users, ...db.pilots].some((u) => u.username === body.username)
      if (body.username && taken) errors.username = ['validation.unique']
      if (Object.keys(errors).length) return invalid(errors)
      const pilot = {
        id: Math.max(100, ...db.pilots.map((p) => p.id)) + 1,
        name: body.name,
        username: body.username,
        phone: body.phone ?? null,
        is_active: true,
        pilot_rank: body.pilot_rank,
      }
      pilot.version = `p${pilot.id}-1`
      db.pilots.push(pilot)
      return HttpResponse.json(
        { ...pilot, one_time_password: 'Xy7-one-time-pass-20' },
        { status: 201 },
      )
    }),

    http.patch(`${API}/pilots/:pilot`, async ({ request, params }) => {
      const refused = manager()
      if (refused) return refused
      const pilot = find(params)
      if (!pilot) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== pilot.version) return stale(pilot, pilot.id)
      for (const f of ['name', 'phone', 'pilot_rank']) if (f in body) pilot[f] = body[f]
      bump(pilot, `p${pilot.id}`)
      return HttpResponse.json(pilot)
    }),

    ...['activate', 'deactivate'].map((action) =>
      http.post(`${API}/pilots/:pilot/${action}`, async ({ request, params }) => {
        const refused = manager()
        if (refused) return refused
        const pilot = find(params)
        if (!pilot) return problem(404, 'NOT_FOUND')
        const body = await request.json()
        if (body.version !== pilot.version) return stale(pilot, pilot.id)
        const active = action === 'activate'
        if (pilot.is_active !== active) {
          pilot.is_active = active
          bump(pilot, `p${pilot.id}`)
        }
        return HttpResponse.json(pilot)
      }),
    ),

    http.get(`${API}/pilot-schedules`, ({ request }) => {
      const refused = signedIn()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      const [from, to] = [query.get('from'), query.get('to')]
      if (!from || !to || to < from) return invalid({ to: ['validation.after_or_equal'] })
      let rows = db.pilotSchedules.filter((e) => e.shift_date >= from && e.shift_date <= to)
      if (query.get('user_id'))
        rows = rows.filter((e) => e.user_id === Number(query.get('user_id')))
      if (query.get('port_shift_id'))
        rows = rows.filter((e) => e.port_shift.id === Number(query.get('port_shift_id')))
      rows = rows
        .map((e) => ({
          ...e,
          is_active: db.pilots.find((p) => p.id === e.user_id)?.is_active ?? false,
        }))
        .sort(
          (a, b) =>
            a.shift_date.localeCompare(b.shift_date) ||
            a.port_shift.start_time.localeCompare(b.port_shift.start_time) ||
            a.id - b.id,
        )
      return page(rows)
    }),

    http.post(`${API}/pilot-schedules`, async ({ request }) => {
      const refused = manager()
      if (refused) return refused
      const { entries = [] } = await request.json()
      const errors = {}
      const seen = new Set()
      entries.forEach((entry, i) => {
        const pilot = db.pilots.find((p) => p.id === entry.user_id)
        const shift = db.portShifts.find((s) => s.id === entry.port_shift_id)
        const key = `${entry.user_id}|${entry.shift_date}|${entry.port_shift_id}`
        const exists = db.pilotSchedules.some(
          (e) =>
            e.user_id === entry.user_id &&
            e.shift_date === entry.shift_date &&
            e.port_shift.id === entry.port_shift_id,
        )
        if (entry.shift_date < today())
          errors[`entries.${i}.shift_date`] = ['errors.schedules.past_date']
        else if (!pilot?.is_active)
          errors[`entries.${i}.user_id`] = ['errors.schedules.person_unavailable']
        else if (!shift?.is_active)
          errors[`entries.${i}.port_shift_id`] = ['errors.schedules.shift_inactive']
        else if (exists || seen.has(key))
          errors[`entries.${i}.shift_date`] = ['errors.schedules.duplicate']
        seen.add(key)
      })
      if (Object.keys(errors).length) return invalid(errors)
      const added = entries.map((entry) => {
        const pilot = db.pilots.find((p) => p.id === entry.user_id)
        const shift = db.portShifts.find((s) => s.id === entry.port_shift_id)
        const row = {
          id: Math.max(0, ...db.pilotSchedules.map((e) => e.id)) + 1,
          user_id: pilot.id,
          name: pilot.name,
          is_active: pilot.is_active,
          shift_date: entry.shift_date,
          port_shift: {
            id: shift.id,
            code: shift.code,
            name: shift.name,
            start_time: shift.start_time,
            end_time: shift.end_time,
          },
        }
        db.pilotSchedules.push(row)
        return row
      })
      return HttpResponse.json({ data: added }, { status: 201 })
    }),

    http.delete(`${API}/pilot-schedules/:id`, ({ params }) => {
      const refused = manager()
      if (refused) return refused
      const entry = db.pilotSchedules.find((e) => e.id === Number(params.id))
      if (!entry) return problem(404, 'NOT_FOUND')
      if (entry.shift_date < today()) return invalid({ shift_date: ['errors.schedules.past_date'] })
      db.pilotSchedules = db.pilotSchedules.filter((e) => e !== entry)
      return new HttpResponse(null, { status: 204 })
    }),

    http.get(`${API}/pilot-rank-limits`, () => {
      const refused = signedIn()
      if (refused) return refused
      return page(db.rankLimits)
    }),

    http.patch(`${API}/pilot-rank-limits/:rank`, async ({ request, params }) => {
      const refused = manager()
      if (refused) return refused
      const limit = db.rankLimits.find((l) => l.pilot_rank === params.rank)
      if (!limit) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== limit.version) return stale(limit, limit.pilot_rank)
      const size = (v) => (v == null ? Infinity : v)
      const next = db.rankLimits.map((l) => (l === limit ? body.max_vessel_loa : l.max_vessel_loa))
      if (next.some((v, i) => i > 0 && size(next[i - 1]) < size(v)))
        return invalid({ max_vessel_loa: ['errors.pilot_rank_limits.order'] })
      limit.max_vessel_loa = body.max_vessel_loa
      bump(limit, `r${RANKS.indexOf(limit.pilot_rank) + 1}`)
      return HttpResponse.json(limit)
    }),
  ]
}

// P-59 safety constraints and tide sets (FE-076). `state` is computed against now, as the API
// does; writes follow the state rules and the overlap check of port-api.yaml.
// /berthing-requests (FE-054). Newest first, with the filters of P-34: status, terminal_id, q (start
// of the IMO number or part of the vessel name) and the ETA range (eta_to before eta_from is 422).
function berthingRequestsHandlers() {
  return [
    http.get(`${API}/berthing-requests`, ({ request }) => {
      if (!currentUser()) return problem(401, 'UNAUTHENTICATED')
      const query = new URL(request.url).searchParams
      const from = query.get('eta_from')
      const to = query.get('eta_to')
      if (from && to && new Date(to) < new Date(from))
        return problem(422, 'VALIDATION_FAILED', {
          errors: { eta_to: ['validation.after_or_equal'] },
        })
      const q = query.get('q')?.toLowerCase()
      let rows = [...db.berthingRequests].sort((a, b) => b.created_at.localeCompare(a.created_at))
      if (query.get('status')) rows = rows.filter((r) => r.status === query.get('status'))
      if (query.get('terminal_id'))
        rows = rows.filter((r) => r.requested_terminal_id === Number(query.get('terminal_id')))
      if (q)
        rows = rows.filter(
          (r) => r.vessel.imo_number.startsWith(q) || r.vessel.name.toLowerCase().includes(q),
        )
      if (from) rows = rows.filter((r) => new Date(r.requested_eta) >= new Date(from))
      if (to) rows = rows.filter((r) => new Date(r.requested_eta) <= new Date(to))
      const page = Number(query.get('page') ?? 1)
      const perPage = Number(query.get('per_page') ?? 25)
      // List rows carry no status_history (port-api.yaml).
      return HttpResponse.json({
        data: rows
          .slice((page - 1) * perPage, page * perPage)
          .map(({ status_history, ...row }) => row), // eslint-disable-line no-unused-vars
        meta: { page, per_page: perPage, total: rows.length },
      })
    }),
    http.get(`${API}/berthing-requests/:id`, ({ params }) => {
      if (!currentUser()) return problem(401, 'UNAUTHENTICATED')
      const found = db.berthingRequests.find((r) => r.id === Number(params.id))
      return found ? HttpResponse.json(found) : problem(404, 'NOT_FOUND')
    }),
    // P-36 decisions: the API's transitions, a version check, and the reason rules.
    http.post(`${API}/berthing-requests/:id/:action`, async ({ params, request }) => {
      const me = currentUser()
      if (!me) return problem(401, 'UNAUTHENTICATED')
      if (me.role !== 'PORT_STAFF') return problem(403, 'FORBIDDEN')
      const found = db.berthingRequests.find((r) => r.id === Number(params.id))
      if (!found) return problem(404, 'NOT_FOUND')
      const move = REQUEST_MOVES[params.action]
      if (!move) return problem(404, 'NOT_FOUND')
      const body = await request.json().catch(() => ({}))
      if (body.version !== found.version)
        return problem(409, 'VERSION_CONFLICT', {
          current: { id: found.id, version: found.version },
        })
      if (!move.from.includes(found.status))
        return problem(409, 'CONFLICT', {
          message_key: 'errors.berthing_requests.illegal_transition',
        })
      if (params.action === 'resubmit' && found.submitted_by !== me.id)
        return problem(403, 'FORBIDDEN')
      const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
      if (move.reason && !reason)
        return problem(422, 'VALIDATION_FAILED', {
          errors: { reason: ['errors.berthing_requests.reason_required'] },
        })
      if (params.action === 'customs-approval' && found.manifestIncomplete)
        return problem(422, 'VALIDATION_FAILED', {
          errors: { manifest: ['errors.berthing_requests.manifest_incomplete'] },
        })
      if (params.action === 'departure' && found.openTasks)
        return problem(409, 'CONFLICT', {
          message_key: `errors.berthing_requests.${found.openTasks}`,
        })
      const changedAt = new Date().toISOString()
      if (params.action === 'reopen-window' && found.planConfirmed)
        return problem(409, 'CONFLICT', { message_key: 'errors.entry_windows.plan_confirmed' })
      // Recompute keeps the status (and its version); a new QUEUED run replaces the result.
      if (move.part1) {
        db.part1Results[found.id] = queuedPart1(found.id)
        if (params.action === 'recompute-windows')
          return HttpResponse.json(
            { ...found, part1_run: { id: 900 + found.id, status: 'QUEUED', queued_at: changedAt } },
            { status: 202 },
          )
      }
      found.status_history = [
        ...found.status_history,
        {
          from_status: found.status,
          to_status: move.to,
          changed_at: changedAt,
          note: move.reason ? reason : null,
          changed_by: { id: me.id, name: me.name },
        },
      ]
      found.status = move.to
      const [, n = '1'] = found.version.split('-')
      found.version = `br${found.id}-${Number(n) + 1}`
      if (params.action !== 'customs-approval' && !move.part1) return HttpResponse.json(found)
      return HttpResponse.json(
        { ...found, part1_run: { id: 900 + found.id, status: 'QUEUED', queued_at: changedAt } },
        { status: 202 },
      )
    }),
  ]
}

export const REQUEST_MOVES = {
  'preliminary-approval': { from: ['SUBMITTED'], to: 'PRELIMINARY_APPROVED' },
  return: { from: ['SUBMITTED'], to: 'NEEDS_REVISION', reason: true },
  reject: { from: ['SUBMITTED'], to: 'REJECTED', reason: true },
  resubmit: { from: ['NEEDS_REVISION'], to: 'SUBMITTED' },
  cancel: { from: ['SUBMITTED', 'NEEDS_REVISION'], to: 'CANCELLED', reason: true },
  'customs-approval': { from: ['PRELIMINARY_APPROVED'], to: 'CUSTOMS_APPROVED' },
  // P-36 departure: refused while a task of the plan is open (`openTasks` on the request).
  departure: { from: ['PLAN_CONFIRMED'], to: 'COMPLETED' },
  // P-37 (FE-057): both answer 202 with a new QUEUED Part 1 run.
  'recompute-windows': { from: ['CUSTOMS_APPROVED'], to: 'CUSTOMS_APPROVED', part1: true },
  'reopen-window': {
    from: ['ENTRY_WINDOW_CONFIRMED', 'RECOMMENDATION_GENERATED'],
    to: 'CUSTOMS_APPROVED',
    reason: true,
    part1: true,
  },
}

const queuedPart1 = (requestId) => ({
  run: { id: 900 + requestId, status: 'QUEUED', outcome: null, finished_at: null },
  proposal: null,
  windows: [],
  blocked_periods: [],
  data_sources: [],
})

// P-39 operational plans (FE-062): every office role reads them; a terminal role gets only its
// terminal's plans and 403 for another terminal. Filters as in the contract.
const PLAN_READERS = ['PORT_GM', 'PORT_STAFF', 'TERMINAL_ADMIN', 'TERMINAL_OFFICER']
function planHandlers() {
  return [
    http.get(`${API}/operational-plans`, ({ request }) => {
      const me = currentUser()
      if (!me) return problem(401, 'UNAUTHENTICATED')
      if (!PLAN_READERS.includes(me.role)) return problem(403, 'FORBIDDEN')
      const url = new URL(request.url)
      const get = (k) => url.searchParams.get(k)
      const scoped = me.role.startsWith('TERMINAL_') ? me.terminal_ids : null
      if (scoped && get('terminal_id') && !scoped.includes(Number(get('terminal_id'))))
        return problem(403, 'FORBIDDEN')
      const from = get('planned_from')
      const to = get('planned_to')
      if (from && to && to < from)
        return problem(422, 'VALIDATION_FAILED', { errors: { planned_to: ['validation.invalid'] } })
      const q = get('q')?.toLowerCase()
      const rows = db.plans.filter(
        (p) =>
          (!scoped || scoped.includes(p.terminal.id)) &&
          (!get('status') || p.status === get('status')) &&
          (!get('terminal_id') || p.terminal.id === Number(get('terminal_id'))) &&
          (!get('vessel_id') || p.vessel.id === Number(get('vessel_id'))) &&
          (!q || p.vessel.imo_number.startsWith(q) || p.vessel.name.toLowerCase().includes(q)) &&
          (!from || (p.planned_end && p.planned_end >= from)) &&
          (!to || (p.planned_start && p.planned_start <= to)),
      )
      const page = Number(get('page') ?? 1)
      const perPage = Number(get('per_page') ?? 25)
      return HttpResponse.json({
        data: rows.slice((page - 1) * perPage, page * perPage),
        meta: { page, per_page: perPage, total: rows.length },
      })
    }),
  ]
}

// P-38 recommendations (FE-059, FE-061). Each GET of the current version records a review
// (db.reviewed holds `${userId}:${recommendationId}`); confirm needs one. `takenResources` on a
// recommendation stands for a berth, tug or pilot booked meanwhile (409 RESOURCE_UNAVAILABLE).
function recommendationHandlers() {
  const staff = () => {
    const me = currentUser()
    if (!me) return [null, problem(401, 'UNAUTHENTICATED')]
    if (me.role !== 'PORT_STAFF') return [null, problem(403, 'FORBIDDEN')]
    return [me, null]
  }
  const bumpRequest = (request, to, me) => {
    request.status_history = [
      ...request.status_history,
      {
        from_status: request.status,
        to_status: to,
        changed_at: new Date().toISOString(),
        note: null,
        changed_by: { id: me.id, name: me.name },
      },
    ]
    request.status = to
    const [, n = '1'] = request.version.split('-')
    request.version = `br${request.id}-${Number(n) + 1}`
  }
  return [
    http.get(`${API}/berthing-requests/:id/recommendation`, ({ params, request: req }) => {
      const [me, denied] = staff()
      if (denied) return denied
      const rec = db.recommendations[Number(params.id)]
      if (!rec) return problem(404, 'NOT_FOUND')
      const wanted = new URL(req.url).searchParams.get('version_no')
      if (wanted && Number(wanted) !== rec.version_no) {
        const older = rec.versions.find((v) => v.version_no === Number(wanted))
        if (!older) return problem(404, 'NOT_FOUND')
        return HttpResponse.json({
          ...rec,
          recommendation_id: older.recommendation_id,
          version: `rec${older.recommendation_id}-1`,
          version_no: older.version_no,
          status: older.status,
        })
      }
      if (rec.recommendation_id) db.reviewed.push(`${me.id}:${rec.recommendation_id}`)
      return HttpResponse.json(rec)
    }),
    http.post(
      `${API}/berthing-requests/:id/recommendation/regenerate`,
      async ({ params, request: req }) => {
        const [, denied] = staff()
        if (denied) return denied
        const request = db.berthingRequests.find((r) => r.id === Number(params.id))
        if (!request) return problem(404, 'NOT_FOUND')
        const rec = db.recommendations[request.id]
        const body = await req.json().catch(() => ({}))
        if ((body.version ?? null) !== (rec?.version ?? null))
          return problem(409, 'VERSION_CONFLICT', { current: { version: rec?.version ?? null } })
        if (request.status === 'PLAN_CONFIRMED')
          return problem(409, 'CONFLICT', { message_key: 'errors.recommendations.plan_confirmed' })
        if (!['ENTRY_WINDOW_CONFIRMED', 'RECOMMENDATION_GENERATED'].includes(request.status))
          return problem(409, 'CONFLICT', {
            message_key: 'errors.berthing_requests.illegal_transition',
          })
        if (db.regenerations.includes(request.id))
          return problem(409, 'CONFLICT', {
            message_key: 'errors.recommendations.regeneration_pending',
          })
        db.regenerations.push(request.id)
        return HttpResponse.json({ accepted: true }, { status: 202 })
      },
    ),
    http.post(
      `${API}/berthing-requests/:id/recommendation/confirm`,
      async ({ params, request: req }) => {
        const [me, denied] = staff()
        if (denied) return denied
        const request = db.berthingRequests.find((r) => r.id === Number(params.id))
        const rec = request && db.recommendations[request.id]
        if (!rec) return problem(404, 'NOT_FOUND')
        const body = await req.json().catch(() => ({}))
        if (body.version !== rec.version)
          return problem(409, 'VERSION_CONFLICT', { current: { version: rec.version } })
        if (request.status === 'PLAN_CONFIRMED')
          return problem(409, 'CONFLICT', { message_key: 'errors.recommendations.plan_confirmed' })
        if (request.status !== 'RECOMMENDATION_GENERATED')
          return problem(409, 'CONFLICT', {
            message_key: 'errors.berthing_requests.illegal_transition',
          })
        if (!db.reviewed.includes(`${me.id}:${rec.recommendation_id}`))
          return problem(409, 'CONFLICT', { message_key: 'errors.recommendations.not_reviewed' })
        const option = rec.options.find((o) => o.id === body.recommendation_option_id)
        if (!option)
          return problem(422, 'VALIDATION_FAILED', {
            errors: {
              recommendation_option_id: ['errors.recommendations.option_not_in_version'],
            },
          })
        if (!option.pilot)
          return problem(409, 'CONFLICT', {
            message_key: 'errors.recommendations.option_incomplete',
          })
        if (rec.takenResources)
          return problem(409, 'RESOURCE_UNAVAILABLE', { resources: rec.takenResources })
        rec.status = 'CONFIRMED'
        rec.versions[0].status = 'CONFIRMED'
        bumpRequest(request, 'PLAN_CONFIRMED', me)
        const part = (pid, type, extra) => ({
          id: pid,
          component_type: type,
          berth_id: null,
          tugboat_id: null,
          terminal_id: null,
          planned_start: option.planned_start,
          planned_end: option.planned_end,
          reservation_state: 'RESERVED',
          ...extra,
        })
        return HttpResponse.json({
          id: 3,
          version: 'plan3-1',
          status: 'CONFIRMED',
          berthing_request_id: request.id,
          recommendation_id: rec.recommendation_id,
          recommendation_option_id: option.id,
          confirmed_by: me.id,
          confirmed_at: new Date().toISOString(),
          components: [
            part(8, 'BERTH', { berth_id: option.berth.id }),
            part(9, 'PILOT'),
            ...option.tugs.map((tug, i) => part(10 + i, 'TUG', { tugboat_id: tug.id })),
          ],
        })
      },
    ),
  ]
}

// P-37 entry windows (FE-057): the latest Part 1 result, and the decision on its proposal. Each
// write checks the version of the proposal; `forecastOutdated` on a result stands for a newer
// forecast having arrived since (409 forecast_outdated).
function entryWindowHandlers() {
  const staffOnly = () => {
    const me = currentUser()
    if (!me) return problem(401, 'UNAUTHENTICATED')
    if (me.role !== 'PORT_STAFF') return problem(403, 'FORBIDDEN')
    return null
  }
  const findProposal = (proposalId) => {
    const entry = Object.entries(db.part1Results).find(
      ([, r]) => r.proposal?.id === Number(proposalId),
    )
    if (!entry) return {}
    const request = db.berthingRequests.find((r) => r.id === Number(entry[0]))
    return { result: entry[1], request }
  }
  const refusal = (result, request, body) => {
    if (body.version !== result.proposal.version)
      return problem(409, 'VERSION_CONFLICT', {
        current: { id: result.proposal.id, version: result.proposal.version },
      })
    if (request.status !== 'CUSTOMS_APPROVED')
      return problem(409, 'CONFLICT', {
        message_key: 'errors.berthing_requests.illegal_transition',
      })
    if (result.proposal.status !== 'PROPOSED')
      return problem(409, 'CONFLICT', { message_key: 'errors.entry_windows.not_open' })
    return null
  }
  const bumpProposal = (proposal) => {
    const [, n = '1'] = proposal.version.split('-')
    proposal.version = `ewp${proposal.id}-${Number(n) + 1}`
  }
  return [
    http.get(`${API}/berthing-requests/:id/part1-result`, ({ params }) => {
      const denied = staffOnly()
      if (denied) return denied
      const result = db.part1Results[Number(params.id)]
      return result ? HttpResponse.json(result) : problem(404, 'NOT_FOUND')
    }),
    http.post(`${API}/entry-window-proposals/:id/confirm`, async ({ params, request: req }) => {
      const denied = staffOnly()
      if (denied) return denied
      const { result, request } = findProposal(params.id)
      if (!result) return problem(404, 'NOT_FOUND')
      const body = await req.json().catch(() => ({}))
      const refused = refusal(result, request, body)
      if (refused) return refused
      if (!result.windows.some((w) => w.id === body.window_id))
        return problem(422, 'VALIDATION_FAILED', {
          errors: { window_id: ['validation.exists'] },
        })
      if (result.forecastOutdated)
        return problem(409, 'CONFLICT', { message_key: 'errors.entry_windows.forecast_outdated' })
      const me = currentUser()
      result.proposal.status = 'CONFIRMED'
      result.proposal.confirmed_window_id = body.window_id
      bumpProposal(result.proposal)
      request.status_history = [
        ...request.status_history,
        {
          from_status: request.status,
          to_status: 'ENTRY_WINDOW_CONFIRMED',
          changed_at: new Date().toISOString(),
          note: null,
          changed_by: { id: me.id, name: me.name },
        },
      ]
      request.status = 'ENTRY_WINDOW_CONFIRMED'
      const [, n = '1'] = request.version.split('-')
      request.version = `br${request.id}-${Number(n) + 1}`
      return HttpResponse.json(request)
    }),
    http.post(`${API}/entry-window-proposals/:id/reject`, async ({ params, request: req }) => {
      const denied = staffOnly()
      if (denied) return denied
      const { result, request } = findProposal(params.id)
      if (!result) return problem(404, 'NOT_FOUND')
      const body = await req.json().catch(() => ({}))
      const refused = refusal(result, request, body)
      if (refused) return refused
      if (!String(body.reason ?? '').trim())
        return problem(422, 'VALIDATION_FAILED', { errors: { reason: ['validation.required'] } })
      result.proposal.status = 'REJECTED'
      bumpProposal(result.proposal)
      return HttpResponse.json(result)
    }),
  ]
}

// /tugboats (FE-068). The Tug Manager changes the fleet; any signed-in user reads it. BUSY is the
// tablet's: the Tug Manager may set AVAILABLE, MAINTENANCE or INACTIVE.
function tugboatsHandlers() {
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const manager = () =>
    signedIn() ?? (currentUser().role === 'TUG_MANAGER' ? null : problem(403, 'FORBIDDEN'))
  const SETTABLE = ['AVAILABLE', 'MAINTENANCE', 'INACTIVE']
  const DECIMAL = /^\d+(\.\d{1,2})?$/
  const two = (v) => Number(v).toFixed(2)
  const find = (params) => db.tugboats.find((t) => t.id === Number(params.tugboat))
  function check(body, partial) {
    const errors = {}
    if (!partial || 'name' in body) {
      if (!body.name) errors.name = ['validation.required']
      else if (db.tugboats.some((t) => t.name === body.name && t.id !== body.id))
        errors.name = ['validation.unique']
    }
    if ((!partial || 'tug_power' in body) && !DECIMAL.test(String(body.tug_power ?? '')))
      errors.tug_power = ['validation.numeric']
    if (body.capacity != null && !DECIMAL.test(String(body.capacity)))
      errors.capacity = ['validation.numeric']
    if ('status' in body && !SETTABLE.includes(body.status)) errors.status = ['validation.invalid']
    return errors
  }

  return [
    http.get(`${API}/tugboats`, ({ request }) => {
      const refused = signedIn()
      if (refused) return refused
      const status = new URL(request.url).searchParams.get('status')
      let rows = [...db.tugboats].sort((a, b) => a.name.localeCompare(b.name))
      if (status) rows = rows.filter((t) => t.status === status)
      return HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
    }),

    http.post(`${API}/tugboats`, async ({ request }) => {
      const refused = manager()
      if (refused) return refused
      const body = await request.json()
      const errors = check(body, false)
      if (Object.keys(errors).length) return problem(422, 'VALIDATION_FAILED', { errors })
      const id = Math.max(0, ...db.tugboats.map((t) => t.id)) + 1
      const tug = {
        id,
        name: body.name,
        tug_power: two(body.tug_power),
        tug_power_unit: body.tug_power_unit,
        capacity: body.capacity == null ? null : two(body.capacity),
        status: body.status ?? 'AVAILABLE',
        tug_master: null,
        version: `t${id}-1`,
      }
      db.tugboats.push(tug)
      return HttpResponse.json(tug, { status: 201 })
    }),

    http.patch(`${API}/tugboats/:tugboat`, async ({ request, params }) => {
      const refused = manager()
      if (refused) return refused
      const tug = find(params)
      if (!tug) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== tug.version)
        return problem(409, 'VERSION_CONFLICT', { current: { id: tug.id, version: tug.version } })
      const errors = check({ ...body, id: tug.id }, true)
      if (Object.keys(errors).length) return problem(422, 'VALIDATION_FAILED', { errors })
      for (const f of ['name', 'tug_power_unit', 'status']) if (f in body) tug[f] = body[f]
      if ('tug_power' in body) tug.tug_power = two(body.tug_power)
      if ('capacity' in body) tug.capacity = body.capacity == null ? null : two(body.capacity)
      tug.version = `t${tug.id}-${Number(tug.version.split('-').at(-1)) + 1}`
      return HttpResponse.json(tug)
    }),
  ]
}

function safetyHandlers() {
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const officer = () =>
    signedIn() ??
    (currentUser().role === 'MARINE_SAFETY_OFFICER' ? null : problem(403, 'FORBIDDEN'))
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const page = (rows) =>
    HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
  const stateOf = (c, now = Date.now()) =>
    Date.parse(c.active_from) > now
      ? 'UPCOMING'
      : c.active_to && Date.parse(c.active_to) <= now
        ? 'EXPIRED'
        : 'ACTIVE'
  const typeOf = (c) => db.constraintTypes.find((t) => t.id === c.constraint_type_id)
  const out = (c) => ({ ...c, state: stateOf(c), constraint_type: typeOf(c) })
  const SCOPE = ['terminal_id', 'berth_id', 'vessel_type_id', 'imdg_class', 'equipment_category_id']
  const overlaps = (c) =>
    db.safetyConstraints.some(
      (o) =>
        o.id !== c.id &&
        o.constraint_type_id === c.constraint_type_id &&
        SCOPE.every((k) => (o[k] ?? null) === (c[k] ?? null)) &&
        Date.parse(o.active_from) < (c.active_to ? Date.parse(c.active_to) : Infinity) &&
        Date.parse(c.active_from) < (o.active_to ? Date.parse(o.active_to) : Infinity),
    )
  const bump = (c) => {
    c.version = `s${c.id}-${Number(c.version.split('-').at(-1)) + 1}`
  }
  const find = (params) => db.safetyConstraints.find((c) => c.id === Number(params.id))
  function checks(c) {
    const errors = {}
    if (c.berth_id != null && c.terminal_id == null)
      errors.terminal_id = ['errors.safety_constraints.terminal_required']
    if (
      c.berth_id != null &&
      !db.berths.find((b) => b.id === c.berth_id)?.terminals.some((t) => t.id === c.terminal_id)
    )
      errors.berth_id = ['errors.safety_constraints.berth_terminal_mismatch']
    if (c.active_to && Date.parse(c.active_to) <= Date.parse(c.active_from))
      errors.active_to = ['errors.safety_constraints.period_invalid']
    if (!Object.keys(errors).length && overlaps(c))
      errors.active_from = ['errors.safety_constraints.overlap']
    return errors
  }

  return [
    http.get(`${API}/constraint-types`, () => {
      const refused = signedIn()
      if (refused) return refused
      const now = Date.now()
      return page(
        db.constraintTypes.map((t) => ({
          ...t,
          has_active_port_wide: db.safetyConstraints.some(
            (c) =>
              c.constraint_type_id === t.id &&
              SCOPE.every((k) => c[k] == null) &&
              stateOf(c, now) === 'ACTIVE',
          ),
        })),
      )
    }),
    http.get(`${API}/imdg-classes`, () => signedIn() ?? page(seedImdgClasses())),
    http.get(`${API}/equipment-categories`, () => signedIn() ?? page(seedEquipmentCategories())),

    http.get(`${API}/safety-constraints`, ({ request }) => {
      const refused = signedIn()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      const pageNo = Number(query.get('page') ?? 1)
      const perPage = Number(query.get('per_page') ?? 25)
      let rows = db.safetyConstraints.map(out)
      if (query.get('state')) rows = rows.filter((c) => c.state === query.get('state'))
      for (const key of ['constraint_type_id', 'terminal_id', 'berth_id'])
        if (query.get(key)) rows = rows.filter((c) => c[key] === Number(query.get(key)))
      rows.sort(
        (a, b) =>
          a.constraint_type_id - b.constraint_type_id || a.active_from.localeCompare(b.active_from),
      )
      return HttpResponse.json({
        data: rows.slice((pageNo - 1) * perPage, pageNo * perPage),
        meta: { page: pageNo, per_page: perPage, total: rows.length },
      })
    }),

    http.post(`${API}/safety-constraints`, async ({ request }) => {
      const refused = officer()
      if (refused) return refused
      const body = await request.json()
      const errors = {}
      if (!body.constraint_type_id) errors.constraint_type_id = ['validation.required']
      if (body.value == null) errors.value = ['validation.required']
      if (!body.active_from) errors.active_from = ['validation.required']
      if (Object.keys(errors).length) return invalid(errors)
      const record = {
        id: Math.max(0, ...db.safetyConstraints.map((c) => c.id)) + 1,
        constraint_type_id: body.constraint_type_id,
        terminal_id: body.terminal_id ?? null,
        berth_id: body.berth_id ?? null,
        vessel_type_id: body.vessel_type_id ?? null,
        imdg_class: body.imdg_class ?? null,
        equipment_category_id: body.equipment_category_id ?? null,
        value: body.value,
        active_from: body.active_from,
        active_to: body.active_to ?? null,
        created_by: currentUser().id,
        version: '',
      }
      record.version = `s${record.id}-1`
      const found = checks(record)
      if (Object.keys(found).length) return invalid(found)
      db.safetyConstraints.push(record)
      return HttpResponse.json(out(record), { status: 201 })
    }),

    http.put(`${API}/safety-constraints/:id`, async ({ request, params }) => {
      const refused = officer()
      if (refused) return refused
      const record = find(params)
      if (!record) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== record.version)
        return problem(409, 'VERSION_CONFLICT', {
          current: { id: record.id, version: record.version },
        })
      const state = stateOf(record)
      if (state === 'EXPIRED')
        return problem(409, 'CONFLICT', { message_key: 'errors.safety_constraints.closed' })
      const { version, ...changes } = body
      void version
      if (state === 'ACTIVE' && Object.keys(changes).some((k) => k !== 'active_to'))
        return invalid({ value: ['errors.safety_constraints.active_fields_only'] })
      if (state === 'ACTIVE' && changes.active_to && Date.parse(changes.active_to) < Date.now())
        return invalid({ active_to: ['errors.safety_constraints.end_in_past'] })
      const next = { ...record, ...changes }
      const found = checks(next)
      if (Object.keys(found).length) return invalid(found)
      Object.assign(record, changes)
      bump(record)
      return HttpResponse.json(out(record))
    }),

    http.post(`${API}/safety-constraints/:id/close`, async ({ request, params }) => {
      const refused = officer()
      if (refused) return refused
      const record = find(params)
      if (!record) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== record.version)
        return problem(409, 'VERSION_CONFLICT', {
          current: { id: record.id, version: record.version },
        })
      const state = stateOf(record)
      if (state !== 'ACTIVE')
        return problem(409, 'CONFLICT', {
          message_key: `errors.safety_constraints.${state === 'EXPIRED' ? 'closed' : 'not_in_force'}`,
        })
      const end = body.active_to ? Date.parse(body.active_to) : Date.now()
      if (end < Date.now() - 1000)
        return invalid({ active_to: ['errors.safety_constraints.end_in_past'] })
      if (record.active_to && end > Date.parse(record.active_to))
        return invalid({ active_to: ['errors.safety_constraints.close_extends'] })
      record.active_to = new Date(end).toISOString()
      bump(record)
      return HttpResponse.json(out(record))
    }),

    http.get(`${API}/tide-constituent-sets`, () => signedIn() ?? page(db.tideSets)),
    http.post(`${API}/tide-constituent-sets/:id/activate`, ({ params }) => {
      const refused = officer()
      if (refused) return refused
      const set = db.tideSets.find((s) => s.id === Number(params.id))
      if (!set) return problem(404, 'NOT_FOUND')
      const datums = [
        ...db.berths.map((b) => b.depth_datum),
        ...db.channels.map((c) => c.depth_datum),
      ]
      if (datums.some((d) => d && d !== set.datum_reference))
        return invalid({ datum_reference: ['errors.tide_sets.datum_mismatch'] })
      if (!set.constituents_count) return invalid({ id: ['errors.tide_sets.empty'] })
      for (const other of db.tideSets) other.is_active = other.id === set.id
      return HttpResponse.json(set)
    }),
  ]
}

// /baplie-files (FE-052 P-31): list with filters, multipart upload with the header match
// (P3-H2: the request whose vessel name is in the file name), the 409s, issues and withdrawal.
// A 409 names its rule in `message_key`; `detail` keeps the English text (backend PR 126).
const BAPLIE_TEXT = {
  duplicate_file: 'This file was already uploaded for this berthing request.',
  parse_pending:
    'Another BAPLIE file of this berthing request is still waiting for its parse result.',
  used_by_plan: 'A confirmed plan used this file. Cancel the plan first.',
}
const baplieConflict = (rule) =>
  problem(409, 'CONFLICT', {
    message_key: `errors.baplie_files.${rule}`,
    detail: BAPLIE_TEXT[rule],
  })
function baplieHandlers() {
  const staff = () => {
    const me = currentUser()
    if (!me) return problem(401, 'UNAUTHENTICATED')
    return me.role === 'PORT_STAFF' ? null : problem(403, 'FORBIDDEN')
  }
  const find = (id) => db.baplieFiles.find((f) => f.id === Number(id))
  return [
    http.get(`${API}/baplie-files`, ({ request }) => {
      const refused = staff()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      let rows = [...db.baplieFiles].sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at))
      if (query.get('status')) rows = rows.filter((f) => f.status === query.get('status'))
      if (query.get('parse_status'))
        rows = rows.filter((f) => f.parse_status === query.get('parse_status'))
      if (query.get('berthing_request_id'))
        rows = rows.filter(
          (f) => f.berthing_request_id === Number(query.get('berthing_request_id')),
        )
      const page = Number(query.get('page') ?? 1)
      const perPage = Number(query.get('per_page') ?? 25)
      return HttpResponse.json({
        data: rows.slice((page - 1) * perPage, page * perPage),
        meta: { page, per_page: perPage, total: rows.length },
      })
    }),
    http.post(`${API}/baplie-files`, async ({ request }) => {
      const refused = staff()
      if (refused) return refused
      return answerBaplieUpload(await request.text())
    }),
    http.get(`${API}/baplie-files/:id/issues`, ({ params }) => {
      const refused = staff()
      if (refused) return refused
      if (!find(params.id)) return problem(404, 'NOT_FOUND')
      const rows = db.baplieIssues[Number(params.id)] ?? []
      return HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
    }),
    http.post(`${API}/baplie-files/:id/withdraw`, async ({ params, request }) => {
      const refused = staff()
      if (refused) return refused
      const found = find(params.id)
      if (!found) return problem(404, 'NOT_FOUND')
      const body = await request.json().catch(() => ({}))
      if (body.version !== found.version)
        return problem(409, 'VERSION_CONFLICT', {
          current: { id: found.id, version: found.version },
        })
      if (found.status === 'WITHDRAWN')
        return problem(422, 'VALIDATION_FAILED', {
          errors: { status: ['errors.baplie_files.already_withdrawn'] },
        })
      const target = db.berthingRequests.find((r) => r.id === found.berthing_request_id)
      if (target?.status === 'PLAN_CONFIRMED' && ['ACTIVE', 'REPLACED'].includes(found.status))
        return baplieConflict('used_by_plan')
      found.status = 'WITHDRAWN'
      found.version = `bf${found.id}-2`
      return HttpResponse.json(found)
    }),
  ]
}

// The upload's answer from the raw multipart body. Tests in jsdom lose the file name on the way
// (its File is not undici's), so they pass the name they picked as `fileName`.
export function answerBaplieUpload(raw, fileName) {
  const name = (fileName ?? raw.match(/name="file"; filename="([^"]*)"/)?.[1] ?? '').toLowerCase()
  let requestId = Number(raw.match(/name="berthing_request_id"\r?\n\r?\n(\d+)/)?.[1]) || null
  if (!requestId) {
    const matches = db.berthingRequests.filter(
      (r) =>
        !['COMPLETED', 'REJECTED', 'CANCELLED', 'PLAN_CANCELLED'].includes(r.status) &&
        name.includes(r.vessel.name.toLowerCase().replaceAll(' ', '_')),
    )
    if (matches.length !== 1)
      return problem(422, 'VALIDATION_FAILED', {
        errors: {
          berthing_request_id: [
            matches.length
              ? 'errors.baplie_files.several_matching_requests'
              : 'errors.baplie_files.no_matching_request',
          ],
        },
      })
    requestId = matches[0].id
  }
  const target = db.berthingRequests.find((r) => r.id === requestId)
  if (!target)
    return problem(422, 'VALIDATION_FAILED', {
      errors: { berthing_request_id: ['validation.exists'] },
    })
  if (['COMPLETED', 'REJECTED', 'CANCELLED', 'PLAN_CANCELLED'].includes(target.status))
    return problem(422, 'VALIDATION_FAILED', {
      errors: { berthing_request_id: ['errors.baplie_files.request_closed'] },
    })
  const open = db.baplieFiles.filter(
    (f) => f.berthing_request_id === requestId && f.status !== 'WITHDRAWN',
  )
  if (open.some((f) => f.parse_status === 'PENDING')) return baplieConflict('parse_pending')
  if (open.some((f) => f.uploadName === name)) return baplieConflict('duplicate_file')
  const id = Math.max(0, ...db.baplieFiles.map((f) => f.id)) + 1
  const now = new Date().toISOString()
  const saved = {
    id,
    berthing_request_id: requestId,
    vessel_id: target.vessel.id,
    file_hash_sha256: String(id).padStart(64, 'b'),
    status: 'STAGED',
    parse_status: 'PENDING',
    is_manually_corrected: false,
    uploaded_by: currentUser().id,
    uploaded_at: now,
    version: `bf${id}-1`,
    uploadName: name,
  }
  db.baplieFiles.push({
    ...saved,
    uploader: { id: currentUser().id, name: currentUser().name },
    vessel: {
      id: target.vessel.id,
      imo_number: target.vessel.imo_number,
      name: target.vessel.name,
    },
    latest_parse_run: {
      status: 'QUEUED',
      outcome: null,
      error_category: null,
      container_count: null,
      queued_at: now,
      finished_at: null,
    },
    issue_counts: { error: 0, warning: 0 },
  })
  const { uploadName, ...answer } = saved // eslint-disable-line no-unused-vars
  return HttpResponse.json(answer, { status: 201 })
}

// P-33: a request's manifest (filters q and full_empty, MISSING = incomplete lines) and the
// vessel particulars (GET/PUT with a version and the beam-below-LOA rule).
function vesselCargoHandlers() {
  const vesselsById = () => {
    const byId = new Map()
    for (const r of db.berthingRequests) byId.set(r.vessel.id, r.vessel)
    return byId
  }
  return [
    http.get(`${API}/berthing-requests/:id/containers`, ({ params, request }) => {
      if (!currentUser()) return problem(401, 'UNAUTHENTICATED')
      if (!db.berthingRequests.some((r) => r.id === Number(params.id)))
        return problem(404, 'NOT_FOUND')
      const query = new URL(request.url).searchParams
      let rows = db.manifest[Number(params.id)] ?? []
      const q = query.get('q')
      if (q) rows = rows.filter((line) => line.container_number.startsWith(q.toUpperCase()))
      const fe = query.get('full_empty')
      if (fe === 'MISSING') rows = rows.filter((l) => !l.full_empty || !l.port_of_discharge)
      else if (fe) rows = rows.filter((l) => l.full_empty === fe)
      const page = Number(query.get('page') ?? 1)
      const perPage = Number(query.get('per_page') ?? 25)
      return HttpResponse.json({
        data: rows.slice((page - 1) * perPage, page * perPage),
        meta: { page, per_page: perPage, total: rows.length },
      })
    }),
    http.get(`${API}/vessels/:id`, ({ params }) => {
      if (!currentUser()) return problem(401, 'UNAUTHENTICATED')
      const found = vesselsById().get(Number(params.id))
      return found ? HttpResponse.json(found) : problem(404, 'NOT_FOUND')
    }),
    http.put(`${API}/vessels/:id`, async ({ params, request }) => {
      const me = currentUser()
      if (!me) return problem(401, 'UNAUTHENTICATED')
      if (me.role !== 'PORT_STAFF') return problem(403, 'FORBIDDEN')
      const found = vesselsById().get(Number(params.id))
      if (!found) return problem(404, 'NOT_FOUND')
      const body = await request.json().catch(() => ({}))
      if (body.version !== found.version)
        return problem(409, 'VERSION_CONFLICT', {
          current: { id: found.id, version: found.version },
        })
      const { version, ...changes } = body // eslint-disable-line no-unused-vars
      const next = { ...found, ...changes }
      if (Number(next.beam) >= Number(next.loa))
        return problem(422, 'VALIDATION_FAILED', { errors: { beam: ['validation.lt'] } })
      const [, n = '1'] = found.version.split('-')
      next.version = `v${found.id}-${Number(n) + 1}`
      for (const r of db.berthingRequests.filter((r) => r.vessel.id === found.id)) r.vessel = next
      return HttpResponse.json(next)
    }),
  ]
}

// P-46 (FE-069): /tug-masters and /tug-master-schedules. The Tug Manager changes them; any
// signed-in user reads them. The tug link is kept on both sides (tug master and tugboat).
function tugMastersHandlers() {
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const manager = () =>
    signedIn() ?? (currentUser().role === 'TUG_MANAGER' ? null : problem(403, 'FORBIDDEN'))
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const bump = (m) => {
    m.version = `m${m.id}-${Number(m.version.split('-').at(-1)) + 1}`
  }
  const stale = (m) =>
    problem(409, 'VERSION_CONFLICT', { current: { id: m.id, version: m.version } })
  const find = (params) => db.tugMasters.find((m) => m.id === Number(params.id))
  const pad = (n) => String(n).padStart(2, '0')
  const today = () => {
    const d = new Date()
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  const page = (rows) =>
    HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
  // Moves the link: frees the master's old tug, takes the new one.
  function relink(master, tugId) {
    if (master.tugboat) {
      const old = db.tugboats.find((t) => t.id === master.tugboat.id)
      if (old) old.tug_master = null
    }
    const tug = tugId == null ? null : db.tugboats.find((t) => t.id === tugId)
    master.tugboat = tug ? { id: tug.id, name: tug.name, status: tug.status } : null
    if (tug) tug.tug_master = { user_id: master.id, name: master.name, is_active: master.is_active }
  }
  const takenBy = (tugId, master) => {
    const tug = db.tugboats.find((t) => t.id === tugId)
    if (!tug) return 'validation.exists'
    if (tug.tug_master && tug.tug_master.user_id !== master?.id)
      return 'errors.tug_masters.tug_taken'
    return null
  }

  return [
    http.get(`${API}/tug-masters`, ({ request }) => {
      const refused = signedIn()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      let rows = [...db.tugMasters].sort((a, b) => a.name.localeCompare(b.name))
      const q = query.get('q')?.toLowerCase()
      if (q) rows = rows.filter((m) => `${m.name} ${m.username}`.toLowerCase().includes(q))
      if (query.get('is_active') != null)
        rows = rows.filter((m) => m.is_active === (query.get('is_active') === '1'))
      return page(rows)
    }),
    http.post(`${API}/tug-masters`, async ({ request }) => {
      const refused = manager()
      if (refused) return refused
      const body = await request.json()
      const errors = {}
      if (!body.name) errors.name = ['validation.required']
      if (!/^[a-z0-9._-]{3,50}$/.test(body.username ?? '')) errors.username = ['validation.regex']
      else if (
        [...db.users, ...db.pilots, ...db.tugMasters].some((u) => u.username === body.username)
      )
        errors.username = ['validation.unique']
      const taken = body.tugboat_id != null && takenBy(body.tugboat_id, null)
      if (taken) errors.tugboat_id = [taken]
      if (Object.keys(errors).length) return invalid(errors)
      const master = {
        id: Math.max(100, ...db.tugMasters.map((m) => m.id)) + 1,
        name: body.name,
        username: body.username,
        phone: body.phone ?? null,
        is_active: true,
        tugboat: null,
      }
      master.version = `m${master.id}-1`
      relink(master, body.tugboat_id ?? null)
      db.tugMasters.push(master)
      return HttpResponse.json(
        { ...master, one_time_password: 'Tg4-one-time-pass-20' },
        { status: 201 },
      )
    }),
    http.patch(`${API}/tug-masters/:id`, async ({ request, params }) => {
      const refused = manager()
      if (refused) return refused
      const master = find(params)
      if (!master) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== master.version) return stale(master)
      for (const f of ['name', 'phone']) if (f in body) master[f] = body[f]
      bump(master)
      return HttpResponse.json(master)
    }),
    http.put(`${API}/tug-masters/:id/tugboat`, async ({ request, params }) => {
      const refused = manager()
      if (refused) return refused
      const master = find(params)
      if (!master) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== master.version) return stale(master)
      if (body.tugboat_id === (master.tugboat?.id ?? null)) return HttpResponse.json(master)
      const taken = body.tugboat_id != null && takenBy(body.tugboat_id, master)
      if (taken) return invalid({ tugboat_id: [taken] })
      relink(master, body.tugboat_id)
      bump(master)
      return HttpResponse.json(master)
    }),
    ...['activate', 'deactivate'].map((action) =>
      http.post(`${API}/tug-masters/:id/${action}`, async ({ request, params }) => {
        const refused = manager()
        if (refused) return refused
        const master = find(params)
        if (!master) return problem(404, 'NOT_FOUND')
        const body = await request.json()
        if (body.version !== master.version) return stale(master)
        const active = action === 'activate'
        if (master.is_active !== active) {
          if (!active) relink(master, null)
          master.is_active = active
          bump(master)
        }
        return HttpResponse.json(master)
      }),
    ),

    http.get(`${API}/tug-master-schedules`, ({ request }) => {
      const refused = signedIn()
      if (refused) return refused
      const query = new URL(request.url).searchParams
      const [from, to] = [query.get('from'), query.get('to')]
      if (!from || !to || to < from) return invalid({ to: ['validation.after_or_equal'] })
      let rows = db.tugSchedules.filter((e) => e.shift_date >= from && e.shift_date <= to)
      if (query.get('user_id'))
        rows = rows.filter((e) => e.user_id === Number(query.get('user_id')))
      if (query.get('port_shift_id'))
        rows = rows.filter((e) => e.port_shift.id === Number(query.get('port_shift_id')))
      rows = rows
        .map((e) => ({
          ...e,
          is_active: db.tugMasters.find((m) => m.id === e.user_id)?.is_active ?? false,
        }))
        .sort(
          (a, b) =>
            a.shift_date.localeCompare(b.shift_date) ||
            a.port_shift.start_time.localeCompare(b.port_shift.start_time) ||
            a.id - b.id,
        )
      return page(rows)
    }),
    http.post(`${API}/tug-master-schedules`, async ({ request }) => {
      const refused = manager()
      if (refused) return refused
      const { entries = [] } = await request.json()
      const errors = {}
      const seen = new Set()
      entries.forEach((entry, i) => {
        const master = db.tugMasters.find((m) => m.id === entry.user_id)
        const shift = db.portShifts.find((s) => s.id === entry.port_shift_id)
        const key = `${entry.user_id}|${entry.shift_date}|${entry.port_shift_id}`
        const exists = db.tugSchedules.some(
          (e) =>
            e.user_id === entry.user_id &&
            e.shift_date === entry.shift_date &&
            e.port_shift.id === entry.port_shift_id,
        )
        if (entry.shift_date < today())
          errors[`entries.${i}.shift_date`] = ['errors.schedules.past_date']
        else if (!master?.is_active)
          errors[`entries.${i}.user_id`] = ['errors.schedules.person_unavailable']
        else if (!shift?.is_active)
          errors[`entries.${i}.port_shift_id`] = ['errors.schedules.shift_inactive']
        else if (exists || seen.has(key))
          errors[`entries.${i}.shift_date`] = ['errors.schedules.duplicate']
        seen.add(key)
      })
      if (Object.keys(errors).length) return invalid(errors)
      const added = entries.map((entry) => {
        const master = db.tugMasters.find((m) => m.id === entry.user_id)
        const shift = db.portShifts.find((s) => s.id === entry.port_shift_id)
        const row = {
          id: Math.max(0, ...db.tugSchedules.map((e) => e.id)) + 1,
          user_id: master.id,
          name: master.name,
          is_active: master.is_active,
          shift_date: entry.shift_date,
          port_shift: {
            id: shift.id,
            code: shift.code,
            name: shift.name,
            start_time: shift.start_time,
            end_time: shift.end_time,
          },
        }
        db.tugSchedules.push(row)
        return row
      })
      return HttpResponse.json({ data: added }, { status: 201 })
    }),
    http.delete(`${API}/tug-master-schedules/:id`, ({ params }) => {
      const refused = manager()
      if (refused) return refused
      const entry = db.tugSchedules.find((e) => e.id === Number(params.id))
      if (!entry) return problem(404, 'NOT_FOUND')
      if (entry.shift_date < today()) return invalid({ shift_date: ['errors.schedules.past_date'] })
      db.tugSchedules = db.tugSchedules.filter((e) => e !== entry)
      return new HttpResponse(null, { status: 204 })
    }),
  ]
}

// P-48 (FE-071): a terminal's equipment. The CT Administrator of that terminal changes it; a
// terminal-scoped user reads only their own terminal. available_quantity is computed here.
function equipmentHandlers() {
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const scope = (params) => {
    const me = currentUser()
    if (!me) return problem(401, 'UNAUTHENTICATED')
    const terminalId = Number(params.terminal)
    if (me.terminal_ids?.length && !me.terminal_ids.includes(terminalId))
      return problem(403, 'FORBIDDEN')
    return null
  }
  const admin = (params) =>
    scope(params) ?? (currentUser().role === 'TERMINAL_ADMIN' ? null : problem(403, 'FORBIDDEN'))
  function check(body) {
    const errors = {}
    const whole = (v) => Number.isInteger(v)
    if (!whole(body.quantity) || body.quantity < 1) errors.quantity = ['validation.min']
    for (const f of ['maintenance_quantity', 'blocked_quantity'])
      if (!whole(body[f]) || body[f] < 0) errors[f] = ['validation.min']
    if (
      !Object.keys(errors).length &&
      body.maintenance_quantity + body.blocked_quantity > body.quantity
    )
      errors.blocked_quantity = ['errors.equipment.units_exceed_quantity']
    const seen = new Set()
    ;(body.capabilities ?? []).forEach((c, i) => {
      if (
        !seedCapabilityTypes().some((t) => t.id === c.capability_type_id) ||
        seen.has(c.capability_type_id)
      )
        errors[`capabilities.${i}.capability_type_id`] = ['validation.distinct']
      seen.add(c.capability_type_id)
    })
    return errors
  }
  function apply(row, body) {
    const types = seedCapabilityTypes()
    Object.assign(row, {
      quantity: body.quantity,
      maintenance_quantity: body.maintenance_quantity,
      blocked_quantity: body.blocked_quantity,
      available_quantity: body.quantity - body.maintenance_quantity - body.blocked_quantity,
      capabilities: body.capabilities
        .map((c) => {
          const { code, name, unit } = types.find((t) => t.id === c.capability_type_id)
          return { capability_type_id: c.capability_type_id, code, name, unit, value: c.value }
        })
        .sort((a, b) => a.capability_type_id - b.capability_type_id),
    })
  }
  return [
    http.get(`${API}/capability-types`, () =>
      currentUser()
        ? HttpResponse.json({
            data: seedCapabilityTypes(),
            meta: { page: 1, per_page: 100, total: seedCapabilityTypes().length },
          })
        : problem(401, 'UNAUTHENTICATED'),
    ),
    http.get(`${API}/terminals/:terminal/equipment`, ({ params }) => {
      const refused = scope(params)
      if (refused) return refused
      const rows = db.equipment
        .filter((e) => e.terminal_id === Number(params.terminal))
        .sort((a, b) => a.equipment_category.id - b.equipment_category.id)
      return HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
    }),
    http.post(`${API}/terminals/:terminal/equipment`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const body = await request.json()
      const terminalId = Number(params.terminal)
      const errors = check(body)
      const category = seedEquipmentCategories().find((c) => c.id === body.equipment_category_id)
      if (!category) errors.equipment_category_id = ['validation.exists']
      else if (
        db.equipment.some(
          (e) => e.terminal_id === terminalId && e.equipment_category.id === category.id,
        )
      )
        errors.equipment_category_id = ['validation.unique']
      if (Object.keys(errors).length) return invalid(errors)
      const row = {
        id: Math.max(0, ...db.equipment.map((e) => e.id)) + 1,
        terminal_id: terminalId,
        equipment_category: category,
      }
      apply(row, body)
      row.version = `e${row.id}-1`
      db.equipment.push(row)
      return HttpResponse.json(row, { status: 201 })
    }),
    http.put(`${API}/terminals/:terminal/equipment/:id`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const row = db.equipment.find(
        (e) => e.id === Number(params.id) && e.terminal_id === Number(params.terminal),
      )
      if (!row) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      if (body.version !== row.version)
        return problem(409, 'VERSION_CONFLICT', { current: { id: row.id, version: row.version } })
      const errors = check(body)
      if (Object.keys(errors).length) return invalid(errors)
      apply(row, body)
      row.version = `e${row.id}-${Number(row.version.split('-').at(-1)) + 1}`
      return HttpResponse.json(row)
    }),
  ]
}

// P-48 productivity profiles (FE-073): ordered by valid_from; periods of the same vessel type may
// not share a day (422 overlap on valid_from).
function productivityHandlers() {
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const signedIn = () => (currentUser() ? null : problem(401, 'UNAUTHENTICATED'))
  const admin = () =>
    signedIn() ?? (currentUser().role === 'TERMINAL_ADMIN' ? null : problem(403, 'FORBIDDEN'))
  const end = (p) => p.valid_to || '9999-12-31'
  function check(next, terminalId, selfId) {
    const errors = {}
    if (!(next.productivity_rate > 0)) errors.productivity_rate = ['validation.gt']
    if (next.rate_unit !== 'MOVES_PER_HOUR') errors.rate_unit = ['validation.in']
    if (!Number.isInteger(next.fixed_overhead_minutes) || next.fixed_overhead_minutes < 0)
      errors.fixed_overhead_minutes = ['validation.min']
    if (!next.valid_from) errors.valid_from = ['validation.required']
    else if (next.valid_to && next.valid_to < next.valid_from)
      errors.valid_to = ['validation.after_or_equal']
    else if (
      db.productivityProfiles.some(
        (p) =>
          p.terminal_id === terminalId &&
          p.id !== selfId &&
          (p.vessel_type_id ?? null) === (next.vessel_type_id ?? null) &&
          p.valid_from <= end(next) &&
          next.valid_from <= end(p),
      )
    )
      errors.valid_from = ['errors.productivity_profiles.overlap']
    return errors
  }
  return [
    http.get(`${API}/terminals/:terminal/productivity-profiles`, ({ params }) => {
      const refused = signedIn()
      if (refused) return refused
      const rows = db.productivityProfiles
        .filter((p) => p.terminal_id === Number(params.terminal))
        .sort((a, b) => a.valid_from.localeCompare(b.valid_from) || a.id - b.id)
      return HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
    }),
    http.post(`${API}/terminals/:terminal/productivity-profiles`, async ({ params, request }) => {
      const refused = admin()
      if (refused) return refused
      const body = await request.json()
      const terminalId = Number(params.terminal)
      const next = { vessel_type_id: null, valid_to: null, ...body }
      const errors = check(next, terminalId, null)
      if (Object.keys(errors).length) return invalid(errors)
      const row = {
        id: Math.max(0, ...db.productivityProfiles.map((p) => p.id)) + 1,
        terminal_id: terminalId,
        ...next,
      }
      row.version = `pp${row.id}-1`
      db.productivityProfiles.push(row)
      return HttpResponse.json(row, { status: 201 })
    }),
    http.put(
      `${API}/terminals/:terminal/productivity-profiles/:id`,
      async ({ params, request }) => {
        const refused = admin()
        if (refused) return refused
        const row = db.productivityProfiles.find(
          (p) => p.id === Number(params.id) && p.terminal_id === Number(params.terminal),
        )
        if (!row) return problem(404, 'NOT_FOUND')
        const { version, ...changes } = await request.json()
        if (version !== row.version)
          return problem(409, 'VERSION_CONFLICT', { current: { id: row.id, version: row.version } })
        const next = { ...row, ...changes }
        const errors = check(next, row.terminal_id, row.id)
        if (Object.keys(errors).length) return invalid(errors)
        Object.assign(row, changes)
        row.version = `pp${row.id}-${Number(row.version.split('-').at(-1)) + 1}`
        return HttpResponse.json(row)
      },
    ),
  ]
}

// P-49 yard structure (FE-072): yards → zones → blocks → slots of a terminal, with capacity
// counted from the slots, the layout endpoint that adds/removes slots, and slot/stack status.
function yardHandlers() {
  const Y = () => db.yard
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const busy = (key) => problem(409, 'CONFLICT', { message_key: key })
  const stale = (row) =>
    problem(409, 'VERSION_CONFLICT', { current: { id: row.id, version: row.version } })
  const bump = (row) => {
    const [head, n] = row.version.split(/-(?=\d+$)/)
    row.version = `${head}-${Number(n) + 1}`
  }
  const nextId = (list) => Math.max(0, ...list.map((r) => r.id)) + 1
  const scope = (params) => {
    const me = currentUser()
    if (!me) return problem(401, 'UNAUTHENTICATED')
    if (me.terminal_ids?.length && !me.terminal_ids.includes(Number(params.terminal)))
      return problem(403, 'FORBIDDEN')
    return null
  }
  const admin = (params) =>
    scope(params) ?? (currentUser().role === 'TERMINAL_ADMIN' ? null : problem(403, 'FORBIDDEN'))
  const page = (rows) =>
    HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
  const byCode = (a, b) => a.code.localeCompare(b.code)

  const types = seedYardZoneTypes()
  const yardOf = (params, id) =>
    Y().yards.find((y) => y.id === Number(id) && y.terminal_id === Number(params.terminal))
  const zoneOf = (params, id) => {
    const z = Y().zones.find((r) => r.id === Number(id))
    return z && yardOf(params, z.container_yard_id) ? z : null
  }
  const blockOf = (params, id) => {
    const b = Y().blocks.find((r) => r.id === Number(id))
    return b && zoneOf(params, b.yard_zone_id) ? b : null
  }
  const slotsOf = (blockId) => Y().slots.filter((s) => s.yard_block_id === blockId)
  const blockView = (b) => {
    const slots = slotsOf(b.id)
    const max = (k) => Math.max(0, ...slots.map((s) => s[k]))
    return {
      ...b,
      bays: max('bay'),
      rows: max('row_no'),
      tiers: max('tier'),
      slots_count: slots.length,
    }
  }
  const zoneView = (z) => {
    const type = types.find((t) => t.id === z.yard_zone_type_id)
    const blocks = Y().blocks.filter((b) => b.yard_zone_id === z.id)
    const slots = blocks.flatMap((b) => slotsOf(b.id))
    // eslint-disable-next-line no-unused-vars
    const { yard_zone_type_id, ...rest } = z
    return {
      ...rest,
      zone_type: { id: type.id, code: type.code, name: type.name },
      zone_detail: type.zone_detail,
      blocks_count: blocks.length,
      capacity: {
        slots: slots.length,
        blocked: slots.filter((s) => s.status === 'BLOCKED').length,
        occupied: slots.filter((s) => s.occupied).length,
      },
    }
  }
  const DETAIL = {
    NONE: [],
    REEFER: ['total_power_plugs', 'power_type'],
    DANGEROUS_GOODS: ['imdg_classes'],
    OOG: ['max_length', 'max_width', 'max_height', 'max_weight'],
  }
  function detailOf(kind, body) {
    const errors = {}
    for (const [k, fields] of Object.entries(DETAIL))
      if (k !== kind) for (const f of fields) if (f in body) errors[f] = ['validation.prohibited']
    if (kind === 'REEFER' && !(body.total_power_plugs >= 1))
      errors.total_power_plugs = ['validation.min']
    if (kind === 'DANGEROUS_GOODS' && !body.imdg_classes?.length)
      errors.imdg_classes = ['validation.required']
    const detail = DETAIL[kind].length
      ? Object.fromEntries(DETAIL[kind].map((f) => [f, body[f] ?? null]))
      : null
    return { errors, detail }
  }
  const removable = (s) => !s.occupied && s.status !== 'BLOCKED'

  return [
    http.get(`${API}/yard-zone-types`, () => page(types)),

    http.get(`${API}/terminals/:terminal/yards`, ({ params }) => {
      const refused = scope(params)
      if (refused) return refused
      return page(
        Y()
          .yards.filter((y) => y.terminal_id === Number(params.terminal))
          .sort(byCode),
      )
    }),
    http.post(`${API}/terminals/:terminal/yards`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const body = await request.json()
      if (Y().yards.some((y) => y.terminal_id === Number(params.terminal) && y.code === body.code))
        return invalid({ code: ['validation.unique'] })
      const row = {
        id: nextId(Y().yards),
        terminal_id: Number(params.terminal),
        status: 'ACTIVE',
        area: null,
        max_floor_load: null,
        latitude: null,
        longitude: null,
        ...body,
      }
      row.version = `cy${row.id}-1`
      Y().yards.push(row)
      return HttpResponse.json(row, { status: 201 })
    }),
    http.put(`${API}/terminals/:terminal/yards/:id`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const row = yardOf(params, params.id)
      if (!row) return problem(404, 'NOT_FOUND')
      const { version, ...changes } = await request.json()
      if (version !== row.version) return stale(row)
      Object.assign(row, changes)
      bump(row)
      return HttpResponse.json(row)
    }),

    http.get(`${API}/terminals/:terminal/yards/:id/zones`, ({ params }) => {
      const refused = scope(params)
      if (refused) return refused
      if (!yardOf(params, params.id)) return problem(404, 'NOT_FOUND')
      return page(
        Y()
          .zones.filter((z) => z.container_yard_id === Number(params.id))
          .map(zoneView)
          .sort(byCode),
      )
    }),
    http.post(`${API}/terminals/:terminal/yards/:id/zones`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      if (!yardOf(params, params.id)) return problem(404, 'NOT_FOUND')
      const body = await request.json()
      const type = types.find((t) => t.id === body.yard_zone_type_id)
      if (!type) return invalid({ yard_zone_type_id: ['validation.exists'] })
      const { errors, detail } = detailOf(type.zone_detail, body)
      if (Y().zones.some((z) => z.container_yard_id === Number(params.id) && z.code === body.code))
        errors.code = ['validation.unique']
      if (Object.keys(errors).length) return invalid(errors)
      const row = {
        id: nextId(Y().zones),
        container_yard_id: Number(params.id),
        code: body.code,
        yard_zone_type_id: type.id,
        detail,
      }
      row.version = `yz${row.id}-1`
      Y().zones.push(row)
      return HttpResponse.json(zoneView(row), { status: 201 })
    }),
    http.get(`${API}/terminals/:terminal/yard-zones/:id`, ({ params }) => {
      const refused = scope(params)
      if (refused) return refused
      const z = zoneOf(params, params.id)
      return z ? HttpResponse.json(zoneView(z)) : problem(404, 'NOT_FOUND')
    }),
    http.put(`${API}/terminals/:terminal/yard-zones/:id`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const z = zoneOf(params, params.id)
      if (!z) return problem(404, 'NOT_FOUND')
      const { version, ...body } = await request.json()
      if (version !== z.version) return stale(z)
      if ('yard_zone_type_id' in body)
        return invalid({ yard_zone_type_id: ['validation.prohibited'] })
      const kind = types.find((t) => t.id === z.yard_zone_type_id).zone_detail
      const { errors, detail } = detailOf(kind, body)
      if (Object.keys(errors).length) return invalid(errors)
      z.code = body.code
      z.detail = detail
      bump(z)
      return HttpResponse.json(zoneView(z))
    }),
    http.delete(`${API}/terminals/:terminal/yard-zones/:id`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const z = zoneOf(params, params.id)
      if (!z) return problem(404, 'NOT_FOUND')
      const { version } = await request.json()
      if (version !== z.version) return stale(z)
      if (Y().blocks.some((b) => b.yard_zone_id === z.id))
        return busy('errors.yard.zone_has_blocks')
      if (db.yardRunning) return busy('errors.yard.run_in_progress')
      Y().zones = Y().zones.filter((r) => r.id !== z.id)
      return new HttpResponse(null, { status: 204 })
    }),

    http.get(`${API}/terminals/:terminal/yard-zones/:id/blocks`, ({ params }) => {
      const refused = scope(params)
      if (refused) return refused
      if (!zoneOf(params, params.id)) return problem(404, 'NOT_FOUND')
      return page(
        Y()
          .blocks.filter((b) => b.yard_zone_id === Number(params.id))
          .map(blockView)
          .sort(byCode),
      )
    }),
    http.post(`${API}/terminals/:terminal/yard-zones/:id/blocks`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      if (!zoneOf(params, params.id)) return problem(404, 'NOT_FOUND')
      const { code } = await request.json()
      if (Y().blocks.some((b) => b.yard_zone_id === Number(params.id) && b.code === code))
        return invalid({ code: ['validation.unique'] })
      const row = { id: nextId(Y().blocks), yard_zone_id: Number(params.id), code }
      row.version = `yb${row.id}-1`
      Y().blocks.push(row)
      return HttpResponse.json(blockView(row), { status: 201 })
    }),
    http.get(`${API}/terminals/:terminal/yard-blocks/:id`, ({ params }) => {
      const refused = scope(params)
      if (refused) return refused
      const b = blockOf(params, params.id)
      return b ? HttpResponse.json(blockView(b)) : problem(404, 'NOT_FOUND')
    }),
    http.put(`${API}/terminals/:terminal/yard-blocks/:id`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const b = blockOf(params, params.id)
      if (!b) return problem(404, 'NOT_FOUND')
      const { code, version } = await request.json()
      if (version !== b.version) return stale(b)
      b.code = code
      bump(b)
      return HttpResponse.json(blockView(b))
    }),
    http.delete(`${API}/terminals/:terminal/yard-blocks/:id`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const b = blockOf(params, params.id)
      if (!b) return problem(404, 'NOT_FOUND')
      const { version } = await request.json()
      if (version !== b.version) return stale(b)
      if (!slotsOf(b.id).every(removable)) return busy('errors.yard.slots_in_use')
      if (db.yardRunning) return busy('errors.yard.run_in_progress')
      Y().slots = Y().slots.filter((s) => s.yard_block_id !== b.id)
      Y().blocks = Y().blocks.filter((r) => r.id !== b.id)
      return new HttpResponse(null, { status: 204 })
    }),
    http.put(`${API}/terminals/:terminal/yard-blocks/:id/layout`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const b = blockOf(params, params.id)
      if (!b) return problem(404, 'NOT_FOUND')
      const { bays, rows, tiers, version } = await request.json()
      if (version !== b.version) return stale(b)
      if (bays * rows * tiers > 5000) return invalid({ bays: ['validation.max'] })
      const current = slotsOf(b.id)
      const inside = (s) => s.bay <= bays && s.row_no <= rows && s.tier <= tiers
      const extra = current.filter((s) => !inside(s))
      if (extra.length && !extra.every(removable)) return busy('errors.yard.slots_in_use')
      if (extra.length && db.yardRunning) return busy('errors.yard.run_in_progress')
      Y().slots = Y().slots.filter((s) => s.yard_block_id !== b.id || inside(s))
      const have = new Set(slotsOf(b.id).map((s) => `${s.bay}-${s.row_no}-${s.tier}`))
      let id = nextId(Y().slots)
      for (let bay = 1; bay <= bays; bay++)
        for (let row = 1; row <= rows; row++)
          for (let tier = 1; tier <= tiers; tier++)
            if (!have.has(`${bay}-${row}-${tier}`)) {
              Y().slots.push({
                id,
                yard_block_id: b.id,
                bay,
                row_no: row,
                tier,
                status: 'ACTIVE',
                occupied: false,
                version: `ys${id}-1`,
              })
              id++
            }
      bump(b)
      return HttpResponse.json(blockView(b))
    }),

    http.get(`${API}/terminals/:terminal/yard-blocks/:id/slots`, ({ params, request }) => {
      const refused = scope(params)
      if (refused) return refused
      const b = blockOf(params, params.id)
      if (!b) return problem(404, 'NOT_FOUND')
      const url = new URL(request.url)
      const perPage = Number(url.searchParams.get('per_page') ?? 25)
      const at = Number(url.searchParams.get('page') ?? 1)
      if (perPage > 100) return invalid({ per_page: ['validation.max'] })
      const rows = slotsOf(b.id).sort(
        (x, y) => x.bay - y.bay || x.row_no - y.row_no || x.tier - y.tier,
      )
      return HttpResponse.json({
        data: rows.slice((at - 1) * perPage, at * perPage),
        meta: { page: at, per_page: perPage, total: rows.length },
      })
    }),
    http.post(
      `${API}/terminals/:terminal/yard-blocks/:id/stack-status`,
      async ({ params, request }) => {
        const refused = admin(params)
        if (refused) return refused
        const b = blockOf(params, params.id)
        if (!b) return problem(404, 'NOT_FOUND')
        const { bay, row_no, status } = await request.json()
        const stack = slotsOf(b.id).filter((s) => s.bay === bay && s.row_no === row_no)
        if (!stack.length) return invalid({ bay: ['validation.exists'] })
        if (status === 'BLOCKED' && stack.some((s) => s.occupied))
          return busy('errors.yard.slot_occupied')
        for (const s of stack)
          if (s.status !== status) {
            s.status = status
            bump(s)
          }
        return HttpResponse.json({ data: stack })
      },
    ),
    http.put(`${API}/terminals/:terminal/yard-slots/:id`, async ({ params, request }) => {
      const refused = admin(params)
      if (refused) return refused
      const s = Y().slots.find((r) => r.id === Number(params.id))
      if (!s || !blockOf(params, s.yard_block_id)) return problem(404, 'NOT_FOUND')
      const { status, version } = await request.json()
      if (version !== s.version) return stale(s)
      if (status === 'BLOCKED' && s.occupied) return busy('errors.yard.slot_occupied')
      s.status = status
      bump(s)
      return HttpResponse.json(s)
    }),
  ]
}

// P-35 (FE-055): the look-ups and creating or editing a berthing request, with the rules of
// port-api.yaml 1.30.0 that the form meets (check digit, draft, cargo, voyage, editable status).
function requestFormHandlers() {
  const invalid = (errors) => problem(422, 'VALIDATION_FAILED', { errors })
  const page = (rows) =>
    HttpResponse.json({ data: rows, meta: { page: 1, per_page: 100, total: rows.length } })
  const vesselTypes = seedVesselTypes()
  const cargoTypes = seedCargoTypes()
  const OPEN = (r) => !['COMPLETED', 'REJECTED', 'CANCELLED', 'PLAN_CANCELLED'].includes(r.status)
  const imoOk = (v) =>
    /^\d{7}$/.test(v ?? '') &&
    [...v.slice(0, 6)].reduce((s, d, i) => s + Number(d) * (7 - i), 0) % 10 === Number(v[6])
  const allVessels = () => {
    const byId = new Map(db.storedVessels.map((v) => [v.id, v]))
    for (const r of db.berthingRequests) byId.set(r.vessel.id, r.vessel)
    return [...byId.values()]
  }
  const terminalOf = (id) => db.terminals.find((t) => t.id === Number(id))

  // The rules of a request's result, for both create and edit.
  function check(next, vessel, selfId) {
    const errors = {}
    const terminal = terminalOf(next.requested_terminal_id)
    if (!terminal) errors.requested_terminal_id = ['validation.exists']
    else if (!terminal.is_active)
      errors.requested_terminal_id = ['errors.berthing_requests.terminal_inactive']
    if (!next.carrier_voyage_number) errors.carrier_voyage_number = ['validation.required']
    if (!next.requested_eta) errors.requested_eta = ['validation.required']
    if (!(next.arrival_draft > 0)) errors.arrival_draft = ['validation.gt']
    else if (next.arrival_draft > vessel.max_draft)
      errors.arrival_draft = ['errors.berthing_requests.arrival_draft_exceeds_max']
    if (!(next.block_coefficient > 0.3 && next.block_coefficient < 1))
      errors.block_coefficient = ['validation.between']
    for (const f of ['gross_tonnage', 'deadweight_tonnes'])
      if (!(Number.isInteger(next[f]) && next[f] >= 1)) errors[f] = ['validation.min']
    const container = vessel.vessel_type?.code === 'CONTAINER'
    if (!container && next.loading_container_count != null)
      errors.loading_container_count = ['errors.berthing_requests.loading_count_not_container']
    if (!container && !next.cargo?.length)
      errors.cargo = ['errors.berthing_requests.cargo_required']
    const seen = new Set()
    ;(next.cargo ?? []).forEach((line, i) => {
      const type = cargoTypes.find((c) => c.id === line.cargo_type_id)
      const key = `${line.cargo_type_id}-${line.operation}`
      if (!type) errors[`cargo.${i}.cargo_type_id`] = ['validation.exists']
      else if (seen.has(key))
        errors[`cargo.${i}.cargo_type_id`] = ['errors.berthing_requests.cargo_line_duplicate']
      else if (!type.terminal_ids.includes(Number(next.requested_terminal_id)))
        errors[`cargo.${i}.cargo_type_id`] = ['errors.berthing_requests.cargo_type_not_handled']
      seen.add(key)
      if (!(line.quantity > 0)) errors[`cargo.${i}.quantity`] = ['validation.gt']
    })
    if (Object.keys(errors).length) return invalid(errors)
    const voyage = next.carrier_voyage_number.toUpperCase()
    if (
      db.berthingRequests.some(
        (r) =>
          r.id !== selfId &&
          r.vessel.id === vessel.id &&
          OPEN(r) &&
          r.carrier_voyage_number.toUpperCase() === voyage,
      )
    )
      return problem(409, 'CONFLICT', { message_key: 'errors.berthing_requests.voyage_taken' })
    return null
  }

  return [
    http.get(`${API}/vessel-types`, () =>
      currentUser()
        ? page([...vesselTypes].sort((a, b) => a.code.localeCompare(b.code)))
        : problem(401, 'UNAUTHENTICATED'),
    ),
    http.get(`${API}/cargo-types`, ({ request }) => {
      if (!currentUser()) return problem(401, 'UNAUTHENTICATED')
      const terminalId = new URL(request.url).searchParams.get('terminal_id')
      if (terminalId && !terminalOf(terminalId))
        return invalid({ terminal_id: ['validation.exists'] })
      const rows = terminalId
        ? cargoTypes.filter((c) => c.terminal_ids.includes(Number(terminalId)))
        : cargoTypes
      return page(rows)
    }),
    http.get(`${API}/vessels`, ({ request }) => {
      if (!currentUser()) return problem(401, 'UNAUTHENTICATED')
      const query = new URL(request.url).searchParams
      const imo = query.get('imo_number')
      if (imo != null && !/^\d{7}$/.test(imo)) return invalid({ imo_number: ['validation.regex'] })
      const q = query.get('q')?.toLowerCase()
      let rows = allVessels().sort((a, b) => a.name.localeCompare(b.name))
      if (imo) rows = rows.filter((v) => v.imo_number === imo)
      if (q)
        rows = rows.filter(
          (v) =>
            v.imo_number.startsWith(q) ||
            v.name.toLowerCase().includes(q) ||
            v.call_sign?.toLowerCase().includes(q),
        )
      return page(rows)
    }),
    http.post(`${API}/berthing-requests`, async ({ request }) => {
      const me = currentUser()
      if (!me) return problem(401, 'UNAUTHENTICATED')
      if (me.role !== 'PORT_STAFF') return problem(403, 'FORBIDDEN')
      const { vessel: sent, ...body } = await request.json()
      if (!sent) return invalid({ vessel: ['validation.required'] })
      if (!imoOk(sent.imo_number))
        return invalid({ 'vessel.imo_number': ['errors.vessels.imo_check_digit'] })
      let vessel = allVessels().find((v) => v.imo_number === sent.imo_number)
      if (!vessel) {
        const type = vesselTypes.find((v) => v.id === sent.vessel_type_id)
        if (!type) return invalid({ 'vessel.vessel_type_id': ['validation.exists'] })
        if (!(sent.beam < sent.loa))
          return invalid({ 'vessel.beam': ['errors.vessels.beam_not_below_loa'] })
        const id = Math.max(0, ...allVessels().map((v) => v.id)) + 1
        vessel = {
          ...sent,
          id,
          vessel_type: { id: type.id, code: type.code, name: type.name },
          version: `v${id}-1`,
        }
      }
      const next = {
        departure_draft: null,
        previous_port: null,
        next_port: null,
        loading_container_count: null,
        egmsw_trip_number: null,
        cargo: [],
        ...body,
      }
      const refused = check(next, vessel, null)
      if (refused) return refused
      const id = Math.max(0, ...db.berthingRequests.map((r) => r.id)) + 1
      const terminal = terminalOf(next.requested_terminal_id)
      const now = new Date().toISOString()
      const row = {
        ...next,
        id,
        status: 'SUBMITTED',
        source: 'MANUAL',
        carrier_voyage_number: next.carrier_voyage_number.toUpperCase(),
        submitted_by: me.id,
        created_at: now,
        version: `br${id}-1`,
        vessel,
        requested_terminal: { id: terminal.id, code: terminal.code, name: terminal.name },
        submitter: { id: me.id, name: me.name },
        status_history: [
          {
            from_status: null,
            to_status: 'SUBMITTED',
            changed_at: now,
            note: null,
            changed_by: { id: me.id, name: me.name },
          },
        ],
      }
      db.berthingRequests.push(row)
      return HttpResponse.json(row, { status: 201 })
    }),
    http.put(`${API}/berthing-requests/:id`, async ({ params, request }) => {
      const me = currentUser()
      if (!me) return problem(401, 'UNAUTHENTICATED')
      if (me.role !== 'PORT_STAFF') return problem(403, 'FORBIDDEN')
      const found = db.berthingRequests.find((r) => r.id === Number(params.id))
      if (!found) return problem(404, 'NOT_FOUND')
      const { version, ...changes } = await request.json()
      if (version !== found.version)
        return problem(409, 'VERSION_CONFLICT', {
          current: { id: found.id, version: found.version },
        })
      if (!['SUBMITTED', 'NEEDS_REVISION'].includes(found.status))
        return problem(409, 'CONFLICT', { message_key: 'errors.berthing_requests.not_editable' })
      if ('vessel' in changes || 'vessel_id' in changes)
        return invalid({ vessel: ['validation.prohibited'] })
      const next = { ...found, ...changes }
      const refused = check(next, found.vessel, found.id)
      if (refused) return refused
      const terminal = terminalOf(next.requested_terminal_id)
      Object.assign(found, changes, {
        carrier_voyage_number: next.carrier_voyage_number.toUpperCase(),
        requested_terminal: { id: terminal.id, code: terminal.code, name: terminal.name },
      })
      const [, n = '1'] = found.version.split('-')
      found.version = `br${found.id}-${Number(n) + 1}`
      return HttpResponse.json(found)
    }),
  ]
}
