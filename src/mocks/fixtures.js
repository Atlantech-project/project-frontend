// Test data for the mock API (FE-034), shaped like port-api.yaml. Test use only.

// GET /system/info (SystemInfo in the contract).
export const PORT = Object.freeze({
  port_id: '0d9f6a52-7c1b-4b7e-9a3e-5a2f1c8d7e10',
  port_code: 'EGALY',
  port_name: 'Alexandria Port',
  license_mode: 'FULL',
  token_warning_days_left: null,
  min_app_version: '1.0.0',
  realtime: null,
})

// Seeded-style accounts (backend DemoUserSeeder): every one starts on a one-time password.
export const TEMP_PASSWORD = 'Temp12345'
export const NEW_PASSWORD = 'Harbour2026'

const user = (id, username, name, role, extra = {}) => ({
  id,
  username,
  name,
  role,
  terminal_ids: [],
  must_change_password: true,
  password: TEMP_PASSWORD,
  active: true,
  ...extra,
})

export function seedUsers() {
  return [
    user(1, 'port.gm', 'Port General Manager', 'PORT_GM'),
    user(2, 'port.staff', 'Port Staff', 'PORT_STAFF', {
      must_change_password: false,
      password: NEW_PASSWORD,
    }),
    user(3, 'terminal.admin', 'Terminal Admin', 'TERMINAL_ADMIN', { terminal_ids: [1] }),
    user(4, 'pilot.01', 'Pilot One', 'MARINE_PILOT'),
    user(5, 'former.staff', 'Former Staff', 'PORT_STAFF', { active: false }),
  ]
}

// A user as GET /users returns it (port-api.yaml User), with the role history of UserDetail.
const TERMINAL_ROLES = ['TERMINAL_ADMIN', 'TERMINAL_OFFICER', 'TERMINAL_SUPERVISOR']
export function apiUserOf(u, { history = false } = {}) {
  const assignment = (role, terminalId, from, to = null) => ({
    role,
    organization_unit_id: terminalId ?? 1,
    unit_type: terminalId ? 'TERMINAL' : 'HARBOUR_AUTHORITY',
    terminal_id: terminalId,
    active_from: from,
    active_to: to,
  })
  const terminalId = TERMINAL_ROLES.includes(u.role) ? (u.terminal_ids[0] ?? null) : null
  const active = u.role
    ? assignment(u.role, terminalId, u.role_from ?? '2026-10-01T08:00:00Z')
    : null
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    phone: null,
    is_active: u.active,
    must_change_password: u.must_change_password,
    version: u.version ?? `v${u.id}-1`,
    created_at: '2026-10-01T08:00:00Z',
    active_role: active,
    ...(history ? { role_history: [...(active ? [active] : []), ...(u.past_roles ?? [])] } : {}),
  }
}

// The signed-in profile the API returns (CT-03): no username, password or status.
export function profileOf({ id, name, role, terminal_ids, must_change_password }) {
  return { id, name, role, terminal_ids, must_change_password }
}

export function seedAuditLogs() {
  const actions = ['CREATE', 'UPDATE', 'STATUS_CHANGE', 'DELETE']
  return Array.from({ length: 45 }, (_, i) => ({
    id: 45 - i,
    actor: { id: 1, name: 'Port General Manager', username: 'port.gm' },
    entity_type: i % 2 ? 'berths' : 'users',
    entity_id: (i % 5) + 1,
    action: actions[i % actions.length],
    before_state: null,
    after_state: { name: `Change ${45 - i}` },
    occurred_at: new Date(Date.UTC(2026, 9, 9, 10, 30 - (i % 30))).toISOString(),
  }))
}

// Registered mobile devices (port-api.yaml UserDevice) with the user they belong to.
export function seedDevices() {
  const device = (id, user_id, platform, app_version, extra = {}) => ({
    id,
    user_id,
    device_id: `${platform.toLowerCase()}-${id}a7f3c9`,
    platform,
    app_version,
    last_seen_at: `2026-10-0${id}T11:58:00Z`,
    revoked_at: null,
    has_push_token: true,
    live_token_count: 1,
    ...extra,
  })
  return [
    device(1, 4, 'ANDROID', '2.4.0'),
    device(2, 4, 'IOS', '2.4.1'),
    device(3, 4, 'ANDROID', '2.3.9', {
      revoked_at: '2026-10-05T09:00:00Z',
      live_token_count: 0,
      has_push_token: false,
    }),
  ]
}

// GET /port-profile and GET /navigation-channels (P-26, FE-047).
export function seedPortProfile() {
  return {
    id: 1,
    public_id: '0d9f6a52-7c1b-4b7e-9a3e-5a2f1c8d7e10',
    port_code: 'EGALY',
    governorate_code: 'EG-ALX',
    name: 'Alexandria Port',
    latitude: 31.19,
    longitude: 29.87,
    timezone: 'Africa/Cairo',
    boundary_coordinates: {
      type: 'Polygon',
      coordinates: [
        [
          [29.84, 31.2],
          [29.9, 31.2],
          [29.9, 31.17],
          [29.84, 31.17],
          [29.84, 31.2],
        ],
      ],
    },
    version: '2026-12-01T09:00:00.000000Z',
  }
}

export function seedChannels() {
  return [
    {
      id: 1,
      name: 'Main entrance channel',
      depth: 14.5,
      depth_datum: 'CD',
      width: 220,
      speed_limit_knots: 8,
      is_active: true,
      version: '2026-12-01T09:00:00.000000Z',
      waypoints: [
        { sequence_order: 1, label: 'Fairway Buoy', latitude: 31.2162, longitude: 29.8541 },
        { sequence_order: 2, label: 'Outer Gate', latitude: 31.221, longitude: 29.8602 },
        { sequence_order: 3, label: 'Inner Gate', latitude: 31.2275, longitude: 29.8688 },
        { sequence_order: 4, label: 'Turning Basin', latitude: 31.2331, longitude: 29.8764 },
      ],
    },
  ]
}

// GET /terminals (P-27, FE-048). Berths are what GET /terminals/{id} lists.
export function seedTerminals() {
  const square = (lon, lat) => ({
    type: 'Polygon',
    coordinates: [
      [
        [lon, lat],
        [Number((lon + 0.01).toFixed(4)), lat],
        [Number((lon + 0.01).toFixed(4)), Number((lat - 0.01).toFixed(4))],
        [lon, Number((lat - 0.01).toFixed(4))],
        [lon, lat],
      ],
    ],
  })
  const terminal = (id, code, name, terminal_type, berths, extra = {}) => ({
    id,
    code,
    name,
    terminal_type,
    boundary_coordinates: null,
    is_active: true,
    version: `t${id}-1`,
    berths,
    ...extra,
  })
  const berth = (id, code, status = 'ACTIVE') => ({ id, code, name: `Berth ${code}`, status })
  return [
    terminal(
      1,
      'CT-A',
      'Terminal A',
      'CONTAINER',
      [berth(1, 'A1'), berth(2, 'A2', 'MAINTENANCE')],
      {
        boundary_coordinates: square(29.86, 31.2),
      },
    ),
    terminal(2, 'CT-B', 'Terminal B', 'CONTAINER', [berth(3, 'B1')]),
    terminal(3, 'GC-C', 'Terminal C', 'NON_CONTAINER', []),
  ]
}

// P-28 berths (FE-049): linked to the seeded terminals; A-02 is shared by A and B.
export function seedBerths() {
  const terminals = Object.fromEntries(
    seedTerminals().map((t) => [
      t.id,
      { id: t.id, code: t.code, name: t.name, terminal_type: t.terminal_type, is_active: true },
    ]),
  )
  const berth = (id, code, ids, [length, water_depth, max_vessel_loa], extra = {}) => ({
    id,
    code,
    name: null,
    length,
    water_depth,
    depth_datum: 'CD',
    max_vessel_loa,
    status: 'ACTIVE',
    latitude: null,
    longitude: null,
    version: `b${id}-1`,
    terminals: ids.map((i) => terminals[i]),
    ...extra,
  })
  return [
    berth(1, 'A-01', [1], [320, 14.5, 300], {
      name: 'Quay A1',
      latitude: 31.2102,
      longitude: 29.857,
    }),
    berth(2, 'A-02', [1, 2], [300, 14, 280], { latitude: 31.2108, longitude: 29.8584 }),
    berth(3, 'B-01', [2], [260, 12.5, 240], { status: 'MAINTENANCE' }),
    berth(4, 'C-03', [3], [180, 10, 170], { status: 'INACTIVE' }),
  ]
}

// P-62 settings (FE-051): the seeded keys of reference-seed.json, plus a DECIMAL and a BOOL
// so every input type is covered.
export function seedPortSettings() {
  const setting = (setting_key, value_type, value, min, max, description) => ({
    setting_key,
    value_type,
    value,
    min,
    max,
    description,
    updated_by: null,
    version: `${setting_key}-1`,
  })
  return [
    setting('berthing_eta_past_tolerance_hours', 'INT', 6, 0, 72, 'Past ETA tolerance'),
    setting('berthing_same_call_window_hours', 'INT', 48, 1, 168, 'Same-call window'),
    setting('min_app_version', 'STRING', '1.0.0', null, null, 'Oldest mobile app version'),
    setting('reminder_lead_minutes', 'INT', 120, null, null, 'Reminder lead time'),
    setting('tide_safety_margin_m', 'DECIMAL', 0.5, 0, 5, 'Extra under-keel margin'),
    setting('weather_alerts_enabled', 'BOOL', true, null, null, 'Send weather alerts'),
  ]
}

// P-62 port shifts (FE-051): three back-to-back shifts; Night ends the next day.
export function seedPortShifts() {
  const shift = (id, code, name, start_time, end_time) => ({
    id,
    code,
    name,
    start_time,
    end_time,
    ends_next_day: end_time < start_time,
    is_active: true,
    version: `s${id}-1`,
  })
  return [
    shift(1, 'MOR', 'Morning', '06:00', '14:00'),
    shift(2, 'AFT', 'Afternoon', '14:00', '22:00'),
    shift(3, 'NGT', 'Night', '22:00', '06:00'),
  ]
}

// P-43 pilots (FE-066): four Marine Pilots, one inactive.
export function seedPilots() {
  const pilot = (id, username, name, pilot_rank, extra = {}) => ({
    id,
    name,
    username,
    phone: null,
    is_active: true,
    pilot_rank,
    version: `p${id}-1`,
    ...extra,
  })
  return [
    pilot(21, 'm.farid', 'Mahmoud Farid', 'FIRST', { phone: '+20 100 000 0021' }),
    pilot(22, 's.amin', 'Sara Amin', 'SECOND'),
    pilot(23, 'l.mansour', 'Laila Mansour', 'THIRD'),
    pilot(24, 'n.salem', 'Nabil Salem', 'SECOND', { is_active: false }),
  ]
}

// P-45 tug fleet (FE-068): four tugs, one without a tug master, one in maintenance, one busy.
export function seedTugboats() {
  const tug = (id, name, tug_power, extra = {}) => ({
    id,
    name,
    tug_power,
    tug_power_unit: 'BOLLARD_PULL_TONNES',
    capacity: null,
    status: 'AVAILABLE',
    tug_master: null,
    version: `t${id}-1`,
    ...extra,
  })
  return [
    tug(1, 'Damietta 1', '55.00', {
      tug_master: { user_id: 41, name: 'Karim Adel', is_active: true },
    }),
    tug(2, 'Damietta 2', '60.50', {
      status: 'BUSY',
      capacity: '12.50',
      tug_master: { user_id: 42, name: 'Hany Sami', is_active: true },
    }),
    tug(3, 'Nile Star', '45.00', { status: 'MAINTENANCE' }),
    tug(4, 'Delta Pusher', '40.00', {
      status: 'INACTIVE',
      tug_master: { user_id: 43, name: 'Omar Fathy', is_active: false },
    }),
  ]
}

export function seedRankLimits() {
  return [
    { pilot_rank: 'FIRST', max_vessel_loa: null, version: 'r1-1' },
    { pilot_rank: 'SECOND', max_vessel_loa: 300, version: 'r2-1' },
    { pilot_rank: 'THIRD', max_vessel_loa: 180, version: 'r3-1' },
  ]
}

// P-59 safety constraints (FE-076): the three types of seed-spec.json, a few constraints around
// "now" (one in force, one upcoming, one expired) and two tide sets.
export function seedConstraintTypes() {
  const type = (id, code, category, unit, comparator, description) => ({
    id,
    code,
    category,
    unit,
    comparator,
    is_hard_safety_limit: true,
    description,
  })
  return [
    type(
      1,
      'MAX_WAVE_HEIGHT_M',
      'ENVIRONMENTAL',
      'METRES',
      'MAX_ALLOWED',
      'Maximum wave height for entry',
    ),
    type(
      2,
      'MAX_WIND_KN',
      'ENVIRONMENTAL',
      'KNOTS',
      'MAX_ALLOWED',
      'Maximum sustained wind for entry',
    ),
    type(3, 'MIN_UKC_M', 'UKC', 'METRES', 'MIN_REQUIRED', 'Minimum under-keel clearance'),
  ]
}

export function seedSafetyConstraints(now = Date.now()) {
  const day = 24 * 3600 * 1000
  const at = (days) => new Date(now + days * day).toISOString()
  const constraint = (id, constraint_type_id, value, from, to, extra = {}) => ({
    id,
    constraint_type_id,
    terminal_id: null,
    berth_id: null,
    vessel_type_id: null,
    imdg_class: null,
    equipment_category_id: null,
    value,
    active_from: at(from),
    active_to: to == null ? null : at(to),
    created_by: 6,
    version: `s${id}-1`,
    ...extra,
  })
  return [
    constraint(1, 2, 25, -30, null),
    constraint(2, 1, 2, -30, 60),
    constraint(3, 3, 1.5, 5, 40, { terminal_id: 1, berth_id: 1 }),
    constraint(4, 2, 30, -90, -31, { terminal_id: 2 }),
  ]
}

export function seedTideSets() {
  return [
    {
      id: 2,
      version_label: 'EG-ALX-V3',
      datum_reference: 'CD',
      valid_from: '2026-06-01',
      is_active: false,
      constituents_count: 37,
    },
    {
      id: 1,
      version_label: 'DEMO-DAMIETTA-LAT',
      datum_reference: 'LAT',
      valid_from: '2026-01-01',
      is_active: false,
      constituents_count: 8,
    },
  ]
}

export function seedEquipmentCategories() {
  return [
    { id: 1, code: 'STS', name: 'Ship-to-shore crane', equipment_role: 'VESSEL_HANDLING' },
    { id: 2, code: 'RTG', name: 'Rubber-tyred gantry', equipment_role: 'CARGO_TRANSPORT' },
    { id: 3, code: 'RS', name: 'Reach stacker', equipment_role: 'CARGO_TRANSPORT' },
    { id: 4, code: 'TT', name: 'Terminal truck', equipment_role: 'TRANSFER_SYSTEM' },
  ]
}

// P-34 berthing requests (FE-054): six requests across the lifecycle, newest first, on
// Terminals A and B, made by Port Staff (one by a user since removed: submitter null).
export function seedBerthingRequests() {
  const terminals = {
    1: { id: 1, code: 'CT-A', name: 'Terminal A' },
    2: { id: 2, code: 'CT-B', name: 'Terminal B' },
  }
  const vessel = (id, name, imo) => ({
    id,
    imo_number: imo,
    name,
    vessel_type_id: 1,
    vessel_type: { id: 1, code: 'CONTAINER', name: 'Container' },
    loa: 210,
    beam: 32.2,
    max_draft: 11.5,
    net_tonnage: 18000,
    moulded_depth: 18.2,
    call_sign: `SV${id}`,
    flag_state: 'EG',
    version: `v${id}-1`,
  })
  // The timeline that leads to each status (P-36), oldest first, a few minutes apart.
  const staff = { id: 2, name: 'Port Staff' }
  const PATHS = {
    SUBMITTED: [],
    NEEDS_REVISION: [['NEEDS_REVISION', 'Arrival draft does not match the BAPLIE file.']],
    PRELIMINARY_APPROVED: [['PRELIMINARY_APPROVED']],
    CUSTOMS_APPROVED: [['PRELIMINARY_APPROVED'], ['CUSTOMS_APPROVED']],
    REJECTED: [['REJECTED', 'The vessel exceeds the draft limit of the requested terminal.']],
    COMPLETED: [['PRELIMINARY_APPROVED'], ['CUSTOMS_APPROVED'], ['COMPLETED', null, null]],
  }
  const historyOf = (status, created) => {
    const at = (minutes) => new Date(Date.parse(created) + minutes * 60000).toISOString()
    const rows = [
      {
        from_status: null,
        to_status: 'SUBMITTED',
        changed_at: created,
        note: null,
        changed_by: staff,
      },
    ]
    for (const [to, note = null, by = staff] of PATHS[status]) {
      rows.push({
        from_status: rows.at(-1).to_status,
        to_status: to,
        changed_at: at(rows.length * 15),
        note,
        changed_by: by,
      })
    }
    return rows
  }
  const request = (id, status, terminalId, v, eta, created, extra = {}) => ({
    id,
    status,
    source: 'MANUAL',
    requested_terminal_id: terminalId,
    requested_eta: eta,
    arrival_draft: 10.5,
    departure_draft: null,
    previous_port: 'GRPIR',
    next_port: null,
    block_coefficient: 0.68,
    gross_tonnage: 35000,
    deadweight_tonnes: 42000,
    loading_container_count: 120,
    egmsw_trip_number: null,
    carrier_voyage_number: `V${id}E`,
    submitted_by: 2,
    created_at: created,
    version: `br${id}-1`,
    vessel: v,
    cargo: [],
    requested_terminal: terminals[terminalId],
    submitter: { id: 2, name: 'Port Staff' },
    status_history: historyOf(status, created),
    ...extra,
  })
  return [
    request(
      1555,
      'SUBMITTED',
      1,
      vessel(77, 'Delta Hope', '9312341'),
      '2026-12-14T06:00:00.000000Z',
      '2026-12-12T10:25:00.000000Z',
    ),
    request(
      1554,
      'NEEDS_REVISION',
      2,
      vessel(78, 'Sea Dawn', '9398478'),
      '2026-12-14T14:00:00.000000Z',
      '2026-12-12T09:10:00.000000Z',
    ),
    request(
      1553,
      'PRELIMINARY_APPROVED',
      1,
      vessel(79, 'Nile Star', '9839430'),
      '2026-12-13T22:00:00.000000Z',
      '2026-12-11T15:40:00.000000Z',
    ),
    request(
      1552,
      'CUSTOMS_APPROVED',
      1,
      vessel(80, 'Coastal Horizon', '9074729'),
      '2026-12-13T08:00:00.000000Z',
      '2026-12-11T08:05:00.000000Z',
    ),
    request(
      1551,
      'REJECTED',
      2,
      vessel(81, 'Blue Meridian', '9176187'),
      '2026-12-12T18:00:00.000000Z',
      '2026-12-10T12:30:00.000000Z',
      { submitter: null, submitted_by: null },
    ),
    request(
      1550,
      'COMPLETED',
      1,
      vessel(77, 'Delta Hope', '9312341'),
      '2026-12-02T06:00:00.000000Z',
      '2026-11-30T09:15:00.000000Z',
    ),
  ]
}

// BAPLIE files (P-31), newest upload first in the list: one parsed and active, one being parsed,
// two failed, one withdrawn. Their issues are keyed by file id.
export function seedBaplieFiles() {
  const vessels = {
    1555: { id: 77, imo_number: '9312341', name: 'Delta Hope' },
    1554: { id: 78, imo_number: '9398478', name: 'Sea Dawn' },
    1553: { id: 79, imo_number: '9839430', name: 'Nile Star' },
  }
  const file = (id, requestId, status, parse, uploadedAt, run, counts = [0, 0]) => ({
    id,
    berthing_request_id: requestId,
    vessel_id: vessels[requestId].id,
    file_hash_sha256: String(id).padStart(64, 'a'),
    status,
    parse_status: parse,
    is_manually_corrected: false,
    uploaded_by: 2,
    uploaded_at: uploadedAt,
    version: `bf${id}-1`,
    uploader: { id: 2, name: 'Port Staff' },
    vessel: vessels[requestId],
    latest_parse_run: run && {
      status: run.status,
      outcome: run.outcome ?? null,
      error_category: run.error ?? null,
      container_count: run.containers ?? null,
      queued_at: uploadedAt,
      finished_at: run.status === 'DONE' || run.status === 'FAILED' ? uploadedAt : null,
    },
    issue_counts: { error: counts[0], warning: counts[1] },
  })
  return [
    file(205, 1554, 'STAGED', 'PENDING', '2026-12-12T10:28:00.000000Z', { status: 'RUNNING' }),
    file(204, 1553, 'STAGED', 'FAILED', '2026-12-12T10:12:00.000000Z', {
      status: 'FAILED',
      error: 'INVALID_ENVELOPE',
    }),
    file(
      203,
      1553,
      'STAGED',
      'QUARANTINED',
      '2026-12-12T10:05:00.000000Z',
      { status: 'DONE', outcome: 'QUARANTINED', containers: 412 },
      [2, 1],
    ),
    file(
      202,
      1555,
      'ACTIVE',
      'PARSED',
      '2026-12-12T09:45:00.000000Z',
      { status: 'DONE', outcome: 'PARSED', containers: 1248 },
      [0, 3],
    ),
    file(201, 1555, 'WITHDRAWN', 'PARSED', '2026-12-11T16:20:00.000000Z', {
      status: 'DONE',
      outcome: 'PARSED',
      containers: 1240,
    }),
  ]
}

export function seedBaplieIssues() {
  return {
    203: [
      {
        id: 1,
        severity: 'ERROR',
        segment_ref: 'EQD+CN (line 42)',
        message: 'Container number MSKU123456 fails the check digit.',
      },
      {
        id: 2,
        severity: 'ERROR',
        segment_ref: 'LOC+11 (line 88)',
        message: 'Port of discharge is missing.',
      },
      {
        id: 3,
        severity: 'WARNING',
        segment_ref: 'MEA+VGM (line 120)',
        message: 'Verified gross mass is missing; the declared weight is used.',
      },
    ],
    202: [
      {
        id: 4,
        severity: 'WARNING',
        segment_ref: 'TMP (line 301)',
        message: 'Reefer temperature has no unit; Celsius is assumed.',
      },
      {
        id: 5,
        severity: 'WARNING',
        segment_ref: 'DIM (line 512)',
        message: 'Out-of-gauge dimension given without a side.',
      },
      {
        id: 6,
        severity: 'WARNING',
        segment_ref: null,
        message: 'Two containers share stowage position 0120482.',
      },
    ],
  }
}

// The manifest of request 1555's active BAPLIE file (P-33): 30 lines, two of them incomplete.
export function seedManifest() {
  const prefixes = ['CSQU', 'MSCU', 'TGHU', 'OOLU', 'CMAU', 'TEMU', 'MEDU']
  const types = [
    {
      code: '22G1',
      length_ft: 20,
      is_high_cube: false,
      type_group: 'GENERAL',
      is_reefer: false,
      teu_factor: 1,
    },
    {
      code: '45G1',
      length_ft: 40,
      is_high_cube: true,
      type_group: 'GENERAL',
      is_reefer: false,
      teu_factor: 2,
    },
    {
      code: '42G1',
      length_ft: 40,
      is_high_cube: false,
      type_group: 'GENERAL',
      is_reefer: false,
      teu_factor: 2,
    },
    {
      code: '45R1',
      length_ft: 40,
      is_high_cube: true,
      type_group: 'REEFER',
      is_reefer: true,
      teu_factor: 2,
    },
  ]
  const loads = ['GRPIR', 'ITGOA', 'MTMAR']
  const lines = Array.from({ length: 30 }, (_, i) => {
    const type = types[i % types.length]
    return {
      id: 5000 + i,
      baplie_file_id: 202,
      container_number: `${prefixes[i % prefixes.length]}${String(3054383 + i * 7919).slice(0, 7)}`,
      size_type: type,
      full_empty: i % 6 === 5 ? 'EMPTY' : 'FULL',
      weight_kg: i % 6 === 5 ? 3800 : 16800 + ((i * 1300) % 9000),
      imdg_class: i % 9 === 2 ? '3' : null,
      reefer_set_temperature: type.is_reefer ? -18 : null,
      stowage: { bay: 10 + (i % 15) * 4, row: (i % 4) * 2 + 2, tier: 82 + (i % 3) * 2 },
      port_of_load: loads[i % loads.length],
      port_of_discharge: 'EGALY',
      oog: null,
    }
  })
  lines[4].full_empty = null
  lines[11].port_of_discharge = null
  return { 1555: lines }
}

// P-46 tug masters (FE-069): two linked to the seeded tugs 1 and 2, one active without a tug,
// one inactive (deactivating clears the link).
export function seedTugMasters() {
  const master = (id, username, name, extra = {}) => ({
    id,
    name,
    username,
    phone: null,
    is_active: true,
    tugboat: null,
    version: `m${id}-1`,
    ...extra,
  })
  return [
    master(41, 'k.adel', 'Karim Adel', {
      phone: '+20 100 000 0041',
      tugboat: { id: 1, name: 'Damietta 1', status: 'AVAILABLE' },
    }),
    master(42, 'h.sami', 'Hany Sami', { tugboat: { id: 2, name: 'Damietta 2', status: 'BUSY' } }),
    master(43, 'o.fathy', 'Omar Fathy', { is_active: false }),
    master(44, 'r.nabil', 'Rami Nabil'),
  ]
}

// P-48 (FE-071): the capability types of reference-seed.json used by the equipment, and Terminal
// A's equipment (one STS crane line with a unit in maintenance, one RTG line).
export function seedCapabilityTypes() {
  return [
    { id: 1, code: 'LIFT_CAPACITY', name: 'Lift capacity', unit: 'TONNES' },
    { id: 2, code: 'OUTREACH', name: 'Outreach', unit: 'METRES' },
    { id: 3, code: 'LIFT_HEIGHT', name: 'Lift height', unit: 'METRES' },
    { id: 4, code: 'MOVES', name: 'Moves per hour', unit: 'MOVES_PER_HOUR' },
  ]
}

export function seedEquipment() {
  const [sts, rtg] = seedEquipmentCategories()
  const types = seedCapabilityTypes()
  const cap = (id, value) => {
    const { code, name, unit } = types.find((t) => t.id === id)
    return { capability_type_id: id, code, name, unit, value }
  }
  return [
    {
      id: 1,
      terminal_id: 1,
      equipment_category: sts,
      quantity: 4,
      maintenance_quantity: 1,
      blocked_quantity: 0,
      available_quantity: 3,
      capabilities: [cap(1, 65), cap(2, 48), cap(3, 36), cap(4, 28)],
      version: 'e1-1',
    },
    {
      id: 2,
      terminal_id: 1,
      equipment_category: rtg,
      quantity: 10,
      maintenance_quantity: 0,
      blocked_quantity: 1,
      available_quantity: 9,
      capabilities: [cap(1, 40.5), cap(3, 18.2)],
      version: 'e2-1',
    },
  ]
}

// P-48 productivity (FE-073): Terminal A's default profile (current, then a new rate from next
// year) and one for vessel type 1.
export function seedProductivityProfiles() {
  const profile = (
    id,
    vessel_type_id,
    productivity_rate,
    fixed_overhead_minutes,
    valid_from,
    valid_to,
  ) => ({
    id,
    terminal_id: 1,
    vessel_type_id,
    productivity_rate,
    rate_unit: 'MOVES_PER_HOUR',
    fixed_overhead_minutes,
    valid_from,
    valid_to,
    version: `pp${id}-1`,
  })
  return [
    profile(1, null, 28, 90, '2026-01-01', '2026-12-31'),
    profile(2, 1, 32.5, 75, '2026-06-01', null),
    profile(3, null, 30, 90, '2027-01-01', null),
  ]
}

// P-49 yard structure (FE-072): reference lists and Terminal A's yard. Slots are generated from
// each block's size; a few hold a container and one stack of G1-B01 is blocked.
export function seedYardZoneTypes() {
  return [
    { id: 1, code: 'DG', name: 'Dangerous goods', zone_detail: 'DANGEROUS_GOODS' },
    { id: 2, code: 'EMP', name: 'Empty', zone_detail: 'NONE' },
    { id: 3, code: 'GEN', name: 'General', zone_detail: 'NONE' },
    { id: 4, code: 'OOG', name: 'Out of gauge', zone_detail: 'OOG' },
    { id: 5, code: 'REF', name: 'Reefer', zone_detail: 'REEFER' },
  ]
}

export function seedImdgClasses() {
  return [
    ['1', 'Explosives'],
    ['2.1', 'Flammable gases'],
    ['2.2', 'Non-flammable gases'],
    ['3', 'Flammable liquids'],
    ['4.1', 'Flammable solids'],
    ['5.1', 'Oxidizing substances'],
    ['6.1', 'Toxic substances'],
    ['8', 'Corrosives'],
    ['9', 'Miscellaneous'],
  ].map(([code, name]) => ({ code, name }))
}

export function seedYard() {
  const yards = [
    {
      id: 1,
      terminal_id: 1,
      code: 'CY-A',
      name: 'Terminal A yard',
      status: 'ACTIVE',
      area: 120000,
      max_floor_load: 25,
      latitude: 31.1842,
      longitude: 29.8725,
      version: 'cy1-1',
    },
  ]
  const zone = (id, code, typeId, detail) => ({
    id,
    container_yard_id: 1,
    code,
    yard_zone_type_id: typeId,
    detail,
    version: `yz${id}-1`,
  })
  const zones = [
    zone(1, 'D1', 1, { imdg_classes: ['3', '4.1', '8'] }),
    zone(2, 'E1', 2, null),
    zone(3, 'G1', 3, null),
    zone(4, 'O1', 4, { max_length: 18, max_width: 5, max_height: 4.5, max_weight: 60 }),
    zone(5, 'R1', 5, { total_power_plugs: 240, power_type: '3-phase 440 V' }),
  ]
  const blocks = [
    { id: 1, yard_zone_id: 3, code: 'G1-B01', size: [6, 4, 4] },
    { id: 2, yard_zone_id: 3, code: 'G1-B02', size: [4, 4, 4] },
    { id: 3, yard_zone_id: 5, code: 'R1-B01', size: [5, 3, 3] },
    { id: 4, yard_zone_id: 5, code: 'R1-B02', size: null },
    { id: 5, yard_zone_id: 1, code: 'D1-B01', size: [4, 2, 3] },
    { id: 6, yard_zone_id: 2, code: 'E1-B01', size: [4, 3, 5] },
  ].map(({ size, ...b }) => ({ ...b, version: `yb${b.id}-1`, size }))
  const slots = []
  let id = 0
  for (const b of blocks) {
    if (!b.size) continue
    const [bays, rows, tiers] = b.size
    for (let bay = 1; bay <= bays; bay++)
      for (let row = 1; row <= rows; row++)
        for (let tier = 1; tier <= tiers; tier++) {
          id++
          // Lower tiers of some stacks hold a container; G1-B01 bay 6 row 4 is blocked.
          const occupied = (bay + row) % 3 === 0 && tier <= 2
          const blocked = b.id === 1 && bay === 6 && row === 4
          slots.push({
            id,
            yard_block_id: b.id,
            bay,
            row_no: row,
            tier,
            status: blocked ? 'BLOCKED' : 'ACTIVE',
            occupied: blocked ? false : occupied,
            version: `ys${id}-1`,
          })
        }
  }
  // eslint-disable-next-line no-unused-vars
  return { yards, zones, blocks: blocks.map(({ size, ...b }) => b), slots }
}

// P-35 look-ups (FE-055, port-api 1.30.0): vessel types, cargo types with the terminals that
// handle them, and a stored bulk carrier that has no request yet.
export function seedVesselTypes() {
  return [
    { id: 3, code: 'BULK_CARRIER', name: 'Bulk carrier' },
    { id: 1, code: 'CONTAINER', name: 'Container ship' },
    { id: 6, code: 'GAS_CARRIER', name: 'Gas carrier' },
    { id: 2, code: 'GENERAL_CARGO', name: 'General cargo ship' },
    { id: 5, code: 'RO_RO', name: 'Ro-ro ship' },
    { id: 4, code: 'TANKER', name: 'Tanker' },
  ]
}

export function seedCargoTypes() {
  const type = (id, code, name, category, terminal_ids, imdg_class = null) => ({
    id,
    code,
    name,
    category,
    imdg_class,
    is_dangerous: imdg_class != null,
    terminal_ids,
  })
  return [
    type(3, 'BREAK_BULK', 'Break bulk', 'BREAK_BULK', [3]),
    type(1, 'CONTAINERS', 'Containers', 'CONTAINERIZED', [1, 2]),
    type(4, 'DRY_BULK', 'Dry bulk', 'DRY_BULK', [3]),
    type(2, 'GENERAL', 'General cargo', 'GENERAL_CARGO', [3]),
    type(5, 'LIQUID_BULK', 'Liquid bulk', 'LIQUID_BULK', []),
    type(6, 'LNG', 'Liquefied natural gas', 'GAS', [], '2.1'),
    type(7, 'RO_RO', 'Ro-ro', 'RO_RO', []),
  ]
}

export function seedStoredVessels() {
  return [
    {
      id: 90,
      imo_number: '9315020',
      name: 'Nile Grain',
      vessel_type_id: 3,
      vessel_type: { id: 3, code: 'BULK_CARRIER', name: 'Bulk carrier' },
      loa: 189.9,
      beam: 32.3,
      max_draft: 12.8,
      net_tonnage: 17500,
      moulded_depth: 17.4,
      call_sign: 'SUNG2',
      flag_state: 'EG',
      version: 'v90-1',
    },
  ]
}

// P-37 entry windows (FE-057): the latest Part 1 result per request id (port-api.yaml
// Part1Result). Coastal Horizon (1552, Customs approved) has two safe windows around a wind block.
export function seedPart1Results() {
  return {
    1552: {
      run: {
        id: 82,
        status: 'DONE',
        outcome: 'WINDOWS_FOUND',
        finished_at: '2026-12-12T10:02:14.000000Z',
      },
      proposal: {
        id: 56,
        version: 'ewp56-1',
        status: 'PROPOSED',
        peak_congestion_score: 0.41,
        confirmed_window_id: null,
      },
      windows: [
        {
          id: 38,
          window_start: '2026-12-13T04:00:00.000000Z',
          window_end: '2026-12-13T09:00:00.000000Z',
          confidence: 0.87,
        },
        {
          id: 37,
          window_start: '2026-12-13T13:00:00.000000Z',
          window_end: '2026-12-13T16:00:00.000000Z',
          confidence: null,
        },
      ],
      blocked_periods: [
        {
          period_start: '2026-12-13T09:00:00.000000Z',
          period_end: '2026-12-13T13:00:00.000000Z',
          limiting_constraint: { id: 1, code: 'MAX_WIND_KN' },
        },
      ],
      data_sources: [
        {
          kind: 'FORECAST',
          source: 'Open-Meteo',
          provider_rank: 'SECONDARY',
          pulled_at: '2026-12-12T10:00:00.000000Z',
          data_stale: true,
        },
        {
          kind: 'TIDE',
          source: 'TIDE-2026-A',
          provider_rank: null,
          pulled_at: '2026-12-12T00:00:00.000000Z',
          data_stale: false,
        },
      ],
    },
  }
}

// P-38 recommendations (FE-059): the current version per request id (port-api.yaml
// Recommendation). For Coastal Horizon (1552): version 2 with two options, the second without a
// pilot; version 1 was replaced.
export function seedRecommendations() {
  const option = (id, rank, berth, start, end, extra = {}) => ({
    id,
    rank,
    berth,
    planned_start: start,
    planned_end: end,
    pilot: { id: 21 },
    tugs: [{ id: 1 }, { id: 2 }],
    service_time_method: 'FORMULA',
    service_time_p50_hours: 8,
    service_time_p90_hours: 10.5,
    delay_risk: 0.1,
    objective_score: 100,
    rationale: 'Earliest berth in the entry window, with no waiting.',
    factors: [
      { type: 'OBJECTIVE_TERM', code: 'RESOURCE_COST', value: 100 },
      { type: 'OBJECTIVE_TERM', code: 'WAITING_TIME', value: 0 },
    ],
    ...extra,
  })
  return {
    1552: {
      run: { id: 61, status: 'OPTIMAL', outcome: 'SOLVED', reason_code: null },
      recommendation_id: 42,
      version: 'rec42-1',
      version_no: 2,
      status: 'PENDING_REVIEW',
      source: 'AI',
      purpose: 'INITIAL',
      binding_constraints: [],
      options: [
        option(
          31,
          1,
          { id: 1, code: 'A-01' },
          '2026-12-13T05:00:00.000000Z',
          '2026-12-13T13:00:00.000000Z',
        ),
        option(
          32,
          2,
          { id: 2, code: 'A-02' },
          '2026-12-13T06:00:00.000000Z',
          '2026-12-13T14:30:00.000000Z',
          {
            pilot: null,
            tugs: [{ id: 3 }],
            service_time_p90_hours: null,
            delay_risk: null,
            rationale: null,
          },
        ),
      ],
      versions: [
        {
          recommendation_id: 42,
          version_no: 2,
          status: 'PENDING_REVIEW',
          source: 'AI',
          purpose: 'INITIAL',
          generated_at: '2026-12-12T11:15:00.000000Z',
        },
        {
          recommendation_id: 41,
          version_no: 1,
          status: 'REPLACED',
          source: 'AI',
          purpose: 'INITIAL',
          generated_at: '2026-12-12T10:40:00.000000Z',
        },
      ],
    },
  }
}

// P-39 operational plans (FE-062), the last confirmed first, as GET /operational-plans answers
// (OperationalPlanSummary). Terminal 1 is Terminal A, 2 is Terminal B.
export function seedPlans() {
  const plan = (id, status, request, vessel, terminal, berth, start, end, confirmedAt) => ({
    id,
    version: `2026-12-${String(10 + (id % 10)).padStart(2, '0')}T08:00:00.000000Z`,
    status,
    berthing_request: request,
    vessel,
    terminal,
    berth,
    planned_start: start,
    planned_end: end,
    confirmed_by: { id: 2, name: 'Port Staff' },
    confirmed_at: confirmedAt,
  })
  const termA = { id: 1, code: 'CT-A', name: 'Terminal A' }
  const termB = { id: 2, code: 'CT-B', name: 'Terminal B' }
  return [
    plan(
      43,
      'CONFIRMED',
      { id: 1556, status: 'PLAN_CONFIRMED', carrier_voyage_number: '220N' },
      { id: 81, imo_number: '9074729', name: 'Nile Pearl' },
      termA,
      { id: 1, code: 'A-01', name: 'Quay A1' },
      '2027-01-02T06:00:00.000000Z',
      '2027-01-02T14:00:00.000000Z',
      '2026-12-31T21:00:00.000000Z',
    ),
    plan(
      42,
      'CONFIRMED',
      { id: 1557, status: 'PLAN_CONFIRMED', carrier_voyage_number: '221N' },
      { id: 82, imo_number: '9321483', name: 'Lotus Wave' },
      termB,
      { id: 3, code: 'B-01', name: null },
      '2027-01-01T20:00:00.000000Z',
      '2027-01-02T04:00:00.000000Z',
      '2026-12-31T18:30:00.000000Z',
    ),
    plan(
      41,
      'COMPLETED',
      { id: 1550, status: 'COMPLETED', carrier_voyage_number: 'V1550E' },
      { id: 77, imo_number: '9312341', name: 'Delta Hope' },
      termA,
      { id: 2, code: 'A-02', name: null },
      '2026-12-02T06:00:00.000000Z',
      '2026-12-02T18:00:00.000000Z',
      '2026-11-30T12:00:00.000000Z',
    ),
    plan(
      40,
      'CANCELLED',
      { id: 1549, status: 'CANCELLED', carrier_voyage_number: null },
      { id: 79, imo_number: '9839430', name: 'Nile Star' },
      termA,
      null,
      null,
      null,
      '2026-11-28T09:15:00.000000Z',
    ),
  ]
}
