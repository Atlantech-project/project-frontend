// GENERATED from contracts/port-api.yaml by scripts/api-types.mjs. Do not edit by hand:
// change the contract file and run `pnpm api:types`. Types are JSDoc only (no TypeScript).

export const API_VERSION = '1.43.0'

// ---- Schemas ----

/**
 * @typedef {object} SyncEvent
 * @property {string} client_event_id
 * @property {'STATUS_UPDATE' | 'ACKNOWLEDGE'} type
 * @property {{ plan_component_id?: number, new_status?: 'STARTED' | 'DONE', notification_id?: number }} payload `{plan_component_id, new_status}` for STATUS_UPDATE, `{notification_id}` for ACKNOWLEDGE.
 * @property {string} reported_at
 * @property {string} client_sent_at
 * @property {'MOBILE' | 'TABLET'} sync_source
 */

/**
 * @typedef {object} SyncEventResult
 * @property {string} client_event_id
 * @property {'APPLIED' | 'DUPLICATE' | 'REJECTED'} result
 * @property {'PLAN_CANCELLED' | 'ILLEGAL_TRANSITION' | 'NOT_ASSIGNED' | 'NOT_FOUND' | 'INVALID_EVENT'} [reason_code]
 * @property {{ status: 'ASSIGNED' | 'STARTED' | 'DONE', version: string }} [current] With `ILLEGAL_TRANSITION` only, the stored state of the task.
 */

/**
 * @typedef {object} SyncEventHistory
 * @property {string} client_event_id
 * @property {string | null} type
 * @property {Record<string, unknown> | null} payload
 * @property {'APPLIED' | 'DUPLICATE' | 'REJECTED'} result
 * @property {string | null} reason_code
 * @property {string} reported_at
 * @property {string} received_at
 * @property {string | null} sync_source
 * @property {{ id: number, component_type: string, vessel: { id?: number, name?: string, imo_number?: string | null }, berth: { id?: number, code?: string } | null, terminal: { id?: number, name?: string } | null } | null} task
 */

/**
 * @typedef {object} SyncChanges
 * @property {Array<SyncTask>} tasks
 * @property {Array<SyncNotification>} notifications
 * @property {Array<{ entity: 'plan_component', id: number }>} removed
 * @property {string} sync_token Opaque. Store it only after saving the answer.
 */

/**
 * @typedef {object} SyncTask
 * @property {number} id
 * @property {string} version
 * @property {'PILOT' | 'TUG' | 'TERMINAL_OPS'} component_type
 * @property {'ASSIGNED' | 'STARTED' | 'DONE'} status
 * @property {string} planned_start
 * @property {string} planned_end
 * @property {'CONFIRMED' | 'CANCELLED' | 'COMPLETED'} plan_status
 * @property {'UPDATED' | 'OVERRIDDEN' | 'CANCELLED' | null} system_label
 * @property {{ id: number, name: string, imo_number: string | null }} vessel
 * @property {{ id: number, code: string } | null} berth
 * @property {{ id: number, name: string } | null} terminal
 * @property {Array<{ id: number, name: string }>} tugboats
 * @property {{ id: number, name: string } | null} pilot
 */

/**
 * @typedef {object} SyncNotification
 * @property {number} id
 * @property {string} type
 * @property {{ type: string, id: number }} related_entity
 * @property {'SENT' | 'FAILED' | 'ACKNOWLEDGED'} status
 * @property {string} sent_at
 * @property {string | null} acknowledged_at
 */

/**
 * ISO 8601 in UTC with microseconds on output; input must carry Z or an offset.
 * @typedef {string} DateTime
 */

/**
 * @typedef {object} PageMeta
 * @property {number} page
 * @property {number} per_page
 * @property {number} total
 */

/**
 * Stable error code (CT-01 error-codes.md); never changes once CT-01 is approved.
 * @typedef {'VALIDATION_FAILED' | 'VERSION_CONFLICT' | 'UNAUTHENTICATED' | 'SESSION_EXPIRED' | 'FORBIDDEN' | 'NOT_FOUND' | 'METHOD_NOT_ALLOWED' | 'ACCOUNT_DISABLED' | 'PASSWORD_CHANGE_REQUIRED' | 'DEVICE_REVOKED' | 'APP_UPDATE_REQUIRED' | 'LICENSE_READ_ONLY' | 'PLAN_LIMIT_EXCEEDED' | 'TOO_MANY_ATTEMPTS' | 'IDEMPOTENCY_KEY_REUSED' | 'SERVICE_UNAVAILABLE' | 'SERVER_ERROR' | 'BAD_REQUEST' | 'CONFLICT' | 'RESOURCE_UNAVAILABLE'} ErrorCode
 */
export const ERROR_CODES = Object.freeze([
  'VALIDATION_FAILED',
  'VERSION_CONFLICT',
  'UNAUTHENTICATED',
  'SESSION_EXPIRED',
  'FORBIDDEN',
  'NOT_FOUND',
  'METHOD_NOT_ALLOWED',
  'ACCOUNT_DISABLED',
  'PASSWORD_CHANGE_REQUIRED',
  'DEVICE_REVOKED',
  'APP_UPDATE_REQUIRED',
  'LICENSE_READ_ONLY',
  'PLAN_LIMIT_EXCEEDED',
  'TOO_MANY_ATTEMPTS',
  'IDEMPOTENCY_KEY_REUSED',
  'SERVICE_UNAVAILABLE',
  'SERVER_ERROR',
  'BAD_REQUEST',
  'CONFLICT',
  'RESOURCE_UNAVAILABLE',
])

/**
 * RFC 9457 problem body. `detail` is English; clients translate by `message_key`.
 * @typedef {object} Problem
 * @property {string} type Identifier of the problem (https://atlantech.io/errors/<kebab-code>), not a page.
 * @property {string} title Short English title per code.
 * @property {number} status
 * @property {ErrorCode} code
 * @property {string} message_key Translation key, errors.<lower_snake code> or errors.<area>.<name> for feature keys.
 * @property {string} detail
 */

/**
 * 422 VALIDATION_FAILED; `errors` maps each field to its failed rules as message keys.
 * @typedef {Problem & { errors: Record<string, Array<string>> }} ValidationProblem
 */

/**
 * 409 VERSION_CONFLICT; `current` is the stored record's id and version token.
 * @typedef {Problem & { current: { id: number, version: DateTime } }} VersionConflictProblem
 */

/**
 * 409 RESOURCE_UNAVAILABLE; `resources` lists every berth, tug or pilot that is not available. `id` is `berths.id`, `tugboats.id` or the pilot's `users.id`. The vessel that holds it is never named.
 * @typedef {Problem & { resources: Array<{ type: 'BERTH' | 'TUG' | 'PILOT', id: number }> }} ResourceUnavailableProblem
 */

/**
 * 426 APP_UPDATE_REQUIRED; `min_app_version` is the port's minimum mobile version.
 * @typedef {Problem & { min_app_version: string }} AppUpdateRequiredProblem
 */

/**
 * @typedef {object} ChangePasswordRequest
 * @property {string} current_password
 * @property {string} new_password
 * @property {string} new_password_confirmation
 */

/**
 * @typedef {object} LoginRequest
 * @property {string} username Trimmed and lowercased by the server before it is checked.
 * @property {string} password
 */

/**
 * @typedef {object} MobileLoginRequest
 * @property {string} username Trimmed and lowercased by the server before it is checked.
 * @property {string} password
 * @property {'ANDROID' | 'IOS'} platform
 */

/**
 * The mobile sign-in answer (CT-04).
 * @typedef {object} MobileSignIn
 * @property {string} token Opaque device token.
 * @property {string} expires_at The expiry at sign-in; each use moves it to 30 days later.
 * @property {UserProfile} user
 */

/**
 * Public port information (CT-04 v1.3).
 * @typedef {object} SystemInfo
 * @property {string} port_id `port_profiles.public_id`.
 * @property {string | null} port_code UN/LOCODE; may be null.
 * @property {string} port_name
 * @property {'SETUP' | 'FULL' | 'READ_ONLY'} license_mode Always `FULL` until the licence work (DEC-54).
 * @property {number | null} token_warning_days_left Always null until the licence work (DEC-54).
 * @property {string} min_app_version The oldest mobile app version the port accepts (`x.y.z`); older apps get 426.
 * @property {{ key: string, scheme: 'ws' | 'wss', port: number } | null} realtime The mobile WebSocket (CT-06), on the same host as the API: `{scheme}://{API host}:{port}/app/{key}`. Null when this server has no live updates.
 */

/**
 * @typedef {object} ChannelAuthRequest
 * @property {string} socket_id The connection id from `pusher:connection_established`.
 * @property {string} channel_name The caller's own channel.
 */

/**
 * The signed-in user (CT-03). One active role (DEC-36); `role` is null when the user has none.
 * @typedef {object} UserProfile
 * @property {number} id
 * @property {string} name
 * @property {'PORT_GM' | 'PORT_STAFF' | 'MARINE_SAFETY_OFFICER' | 'PILOTAGE_MANAGER' | 'PILOTAGE_OFFICER' | 'MARINE_PILOT' | 'TUG_MANAGER' | 'TUG_OFFICER' | 'TUG_MASTER' | 'TERMINAL_ADMIN' | 'TERMINAL_OFFICER' | 'TERMINAL_SUPERVISOR' | null} role
 * @property {Array<number>} terminal_ids The terminal of a TERMINAL role; empty for every other role.
 * @property {boolean} must_change_password
 */

/**
 * @typedef {object} RoleAssignment
 * @property {'PORT_GM' | 'PORT_STAFF' | 'MARINE_SAFETY_OFFICER' | 'PILOTAGE_MANAGER' | 'PILOTAGE_OFFICER' | 'MARINE_PILOT' | 'TUG_MANAGER' | 'TUG_OFFICER' | 'TUG_MASTER' | 'TERMINAL_ADMIN' | 'TERMINAL_OFFICER' | 'TERMINAL_SUPERVISOR'} role
 * @property {number} organization_unit_id
 * @property {'HARBOUR_AUTHORITY' | 'MARINE_SERVICES' | 'TERMINAL'} unit_type
 * @property {number | null} terminal_id
 * @property {DateTime} active_from
 * @property {DateTime | null} active_to
 */

/**
 * @typedef {object} User
 * @property {number} id
 * @property {string} name
 * @property {string} username
 * @property {string | null} phone
 * @property {boolean} is_active
 * @property {boolean} must_change_password
 * @property {string} version Opaque version token; send it back with every update.
 * @property {DateTime} created_at
 * @property {RoleAssignment | null} active_role
 */

/**
 * @typedef {User & { role_history: Array<RoleAssignment> }} UserDetail
 */

/**
 * @typedef {User & { one_time_password: string }} CreatedUser
 */

/**
 * @typedef {object} CreateUserRequest
 * @property {string} name
 * @property {string} username Lowercased by the server; unique.
 * @property {string | null} [phone]
 */

/**
 * @typedef {object} VersionRequest
 * @property {string} version The record's `version` as last read.
 */

/**
 * @typedef {object} AssignRoleRequest
 * @property {'PORT_GM' | 'PORT_STAFF' | 'MARINE_SAFETY_OFFICER' | 'PILOTAGE_MANAGER' | 'PILOTAGE_OFFICER' | 'MARINE_PILOT' | 'TUG_MANAGER' | 'TUG_OFFICER' | 'TUG_MASTER' | 'TERMINAL_ADMIN' | 'TERMINAL_OFFICER' | 'TERMINAL_SUPERVISOR'} role
 * @property {number} [terminal_id] Required for TERMINAL_ADMIN, TERMINAL_OFFICER and TERMINAL_SUPERVISOR; refused for any other role.
 * @property {string} version
 */

/**
 * @typedef {object} UserDevice
 * @property {number} id
 * @property {string} device_id
 * @property {'ANDROID' | 'IOS'} platform
 * @property {string} app_version
 * @property {DateTime | null} last_seen_at
 * @property {DateTime | null} revoked_at
 * @property {boolean} has_push_token
 * @property {number} live_token_count Tokens that are neither revoked nor expired.
 */

/**
 * @typedef {object} RevokeAllResult
 * @property {number} devices_revoked
 * @property {number} tokens_revoked
 */

/**
 * A GeoJSON Polygon with `[longitude, latitude]` positions; every ring has at least four positions and is closed (the first position equals the last).
 * @typedef {object} GeoJsonPolygon
 * @property {'Polygon'} type
 * @property {Array<Array<Array<number>>>} coordinates
 */

/**
 * @typedef {'CONTAINER' | 'NON_CONTAINER'} TerminalType
 */
export const TERMINAL_TYPES = Object.freeze(['CONTAINER', 'NON_CONTAINER'])

/**
 * Administrative status only; reserved or occupied comes from the plans.
 * @typedef {'ACTIVE' | 'MAINTENANCE' | 'INACTIVE'} BerthStatus
 */
export const BERTH_STATUSS = Object.freeze(['ACTIVE', 'MAINTENANCE', 'INACTIVE'])

/**
 * @typedef {object} Terminal
 * @property {number} id
 * @property {string} code
 * @property {string} name
 * @property {TerminalType} terminal_type
 * @property {GeoJsonPolygon | null} boundary_coordinates
 * @property {boolean} is_active
 * @property {string} version Opaque version token; send it back with every update.
 * @property {number} [berths_count] In the list only. How many berths the terminal may use (a shared berth counts for each of its terminals).
 */

/**
 * @typedef {Terminal & { berths: Array<{ id: number, code: string, name: string | null, status: BerthStatus }> }} TerminalDetail
 */

/**
 * @typedef {object} Berth
 * @property {number} id
 * @property {string} code
 * @property {string | null} name
 * @property {number} length Metres.
 * @property {number} water_depth Metres below `depth_datum`.
 * @property {string} depth_datum
 * @property {number} max_vessel_loa Metres; never more than `length`.
 * @property {BerthStatus} status
 * @property {number | null} latitude
 * @property {number | null} longitude
 * @property {string} version Opaque version token; send it back with every update.
 * @property {Array<{ id: number, code: string, name: string, terminal_type: TerminalType, is_active: boolean }>} terminals The terminals that may use the berth; more than one for a shared berth (DEC-51).
 */

/**
 * @typedef {'VESSEL_HANDLING' | 'CARGO_TRANSPORT' | 'TRANSFER_SYSTEM'} EquipmentRole
 */
export const EQUIPMENT_ROLES = Object.freeze([
  'VESSEL_HANDLING',
  'CARGO_TRANSPORT',
  'TRANSFER_SYSTEM',
])

/**
 * @typedef {'TONNES' | 'METRES' | 'TONNES_PER_HOUR' | 'CUBIC_METRES_PER_HOUR' | 'MOVES_PER_HOUR' | 'COUNT' | 'BAR'} CapabilityUnit
 */
export const CAPABILITY_UNITS = Object.freeze([
  'TONNES',
  'METRES',
  'TONNES_PER_HOUR',
  'CUBIC_METRES_PER_HOUR',
  'MOVES_PER_HOUR',
  'COUNT',
  'BAR',
])

/**
 * @typedef {object} EquipmentCategory
 * @property {number} id
 * @property {string} code
 * @property {string} name
 * @property {EquipmentRole} equipment_role
 */

/**
 * @typedef {object} VesselType
 * @property {number} id
 * @property {string} code
 * @property {string} name
 */

/**
 * @typedef {object} CargoType
 * @property {number} id
 * @property {string} code
 * @property {string} name
 * @property {'GENERAL_CARGO' | 'BREAK_BULK' | 'DRY_BULK' | 'LIQUID_BULK' | 'GAS' | 'RO_RO' | 'CONTAINERIZED'} category
 * @property {string | null} imdg_class The IMDG class code (see `GET /imdg-classes`), or null.
 * @property {boolean} is_dangerous True when `imdg_class` is set.
 * @property {Array<number>} terminal_ids The terminals that handle this type, ascending.
 */

/**
 * @typedef {object} CapabilityType
 * @property {number} id
 * @property {string} code
 * @property {string} name
 * @property {CapabilityUnit} unit
 */

/**
 * @typedef {object} YardTask
 * @property {number} id The plan component, the same id as on the supervisor's tablet (CT-07).
 * @property {string} version
 * @property {'UNASSIGNED' | 'ASSIGNED' | 'STARTED' | 'DONE'} status
 * @property {{ id: number, name: string }} vessel
 * @property {{ id: number, code: string } | null} berth
 * @property {DateTime} planned_start
 * @property {DateTime} planned_end
 * @property {number} berthing_request_id
 * @property {number} operational_plan_id
 * @property {{ id: number, name: string, is_available: boolean } | null} supervisor Null when nobody is assigned.
 * @property {{ id: number, name: string } | null} assigned_by The officer who chose the supervisor. Null with a `supervisor` means the system assigned them from the shifts.
 * @property {string | null} assigned_at
 * @property {'UNASSIGNED' | 'SUPERVISOR_UNAVAILABLE' | 'SHIFT_ENDED' | null} attention Why an open task needs the officer. More values may be added; treat an unknown one as "needs attention".
 */

/**
 * @typedef {object} TerminalSupervisor
 * @property {number} id
 * @property {string} name
 * @property {boolean} is_active Always true; only active supervisors are listed.
 * @property {number} open_tasks How many open yard tasks this supervisor has now.
 * @property {boolean} on_shift Whether the roster has them on shift at `at`.
 */

/**
 * @typedef {object} AssignSupervisorRequest
 * @property {number} supervisor_user_id
 * @property {Array<{ id: number, version: string }>} tasks Each task once.
 */

/**
 * @typedef {object} Equipment
 * @property {number} id
 * @property {number} terminal_id
 * @property {EquipmentCategory} equipment_category
 * @property {number} quantity
 * @property {number} maintenance_quantity
 * @property {number} blocked_quantity
 * @property {number} available_quantity Computed by the database (quantity - maintenance - blocked); never sent.
 * @property {Array<{ capability_type_id: number, code: string, name: string, unit: CapabilityUnit, value: number }>} capabilities Ordered by `capability_type_id`.
 * @property {string} version Opaque version token; it also changes when only the capabilities change.
 */

/**
 * @typedef {object} EquipmentCapabilityInput
 * @property {number} capability_type_id Each type at most once.
 * @property {number} value At most 3 decimals, in the capability type's unit.
 */

/**
 * maintenance_quantity + blocked_quantity may not exceed quantity.
 * @typedef {object} CreateEquipmentRequest
 * @property {number} equipment_category_id Unique per terminal.
 * @property {number} quantity
 * @property {number} maintenance_quantity
 * @property {number} blocked_quantity
 * @property {Array<EquipmentCapabilityInput>} capabilities The full list; it replaces the stored one. May be empty, but must be sent.
 */

/**
 * maintenance_quantity + blocked_quantity may not exceed quantity.
 * @typedef {object} UpdateEquipmentRequest
 * @property {number} quantity
 * @property {number} maintenance_quantity
 * @property {number} blocked_quantity
 * @property {Array<EquipmentCapabilityInput>} capabilities The full list; it replaces the stored one. May be empty, but must be sent.
 * @property {string} version The equipment's `version` as last read.
 */

/**
 * @typedef {'NONE' | 'REEFER' | 'DANGEROUS_GOODS' | 'OOG'} ZoneDetail
 */
export const ZONE_DETAILS = Object.freeze(['NONE', 'REEFER', 'DANGEROUS_GOODS', 'OOG'])

/**
 * Administrative only; a recorded container is shown by `occupied`.
 * @typedef {'ACTIVE' | 'BLOCKED'} YardSlotStatus
 */
export const YARD_SLOT_STATUSS = Object.freeze(['ACTIVE', 'BLOCKED'])

/**
 * @typedef {'ACTIVE' | 'MAINTENANCE' | 'INACTIVE'} FacilityStatus
 */
export const FACILITY_STATUSS = Object.freeze(['ACTIVE', 'MAINTENANCE', 'INACTIVE'])

/**
 * @typedef {object} YardZoneType
 * @property {number} id
 * @property {string} code
 * @property {string} name
 * @property {ZoneDetail} zone_detail
 */

/**
 * @typedef {object} ImdgClass
 * @property {string} code
 * @property {string} name
 */

/**
 * @typedef {object} ContainerYard
 * @property {number} id
 * @property {number} terminal_id
 * @property {string} code
 * @property {string} name
 * @property {FacilityStatus} status
 * @property {number | null} area
 * @property {number | null} max_floor_load
 * @property {number | null} latitude
 * @property {number | null} longitude
 * @property {string} version Opaque version token; send it back with every update.
 */

/**
 * @typedef {object} YardZone
 * @property {number} id
 * @property {number} container_yard_id
 * @property {string} code
 * @property {{ id: number, code: string, name: string }} zone_type
 * @property {ZoneDetail} zone_detail
 * @property {Record<string, unknown> | null} detail Null for NONE. REEFER: total_power_plugs, power_type. DANGEROUS_GOODS: imdg_classes. OOG: max_length, max_width, max_height, max_weight (each may be null).
 * @property {number} blocks_count
 * @property {{ slots: number, blocked: number, occupied: number }} capacity Counted from the slots of the zone, never stored.
 * @property {string} version Opaque version token; it also changes when only the detail changes.
 */

/**
 * @typedef {object} YardBlock
 * @property {number} id
 * @property {number} yard_zone_id
 * @property {string} code
 * @property {number} bays Counted from the slots; 0 for a block with no slots.
 * @property {number} rows
 * @property {number} tiers
 * @property {number} slots_count
 * @property {string} version Opaque version token; it also changes when the size changes.
 */

/**
 * @typedef {object} YardSlot
 * @property {number} id
 * @property {number} yard_block_id
 * @property {number} bay
 * @property {number} row_no
 * @property {number} tier
 * @property {YardSlotStatus} status
 * @property {boolean} occupied True when a container is recorded in the slot (not written by this API).
 * @property {string} version
 */

/**
 * @typedef {object} CreateContainerYardRequest
 * @property {string} code Unique per terminal.
 * @property {string} name
 * @property {number | null} [area] m2
 * @property {number | null} [max_floor_load] tonnes per m2
 * @property {FacilityStatus} [status]
 * @property {number | null} [latitude]
 * @property {number | null} [longitude]
 */

/**
 * @typedef {object} UpdateContainerYardRequest
 * @property {string} [code]
 * @property {string} [name]
 * @property {number | null} [area] m2
 * @property {number | null} [max_floor_load] tonnes per m2
 * @property {FacilityStatus} [status]
 * @property {number | null} [latitude]
 * @property {number | null} [longitude]
 * @property {string} version The yard's `version` as last read.
 */

/**
 * @typedef {object} CreateYardZoneRequest
 * @property {number} yard_zone_type_id
 * @property {string} code Unique per yard.
 * @property {number} [total_power_plugs] REEFER zones only.
 * @property {string | null} [power_type] REEFER zones only.
 * @property {Array<string>} [imdg_classes] DANGEROUS_GOODS zones only; IMDG class codes, each at most once.
 * @property {number | null} [max_length] OOG zones only, m.
 * @property {number | null} [max_width] OOG zones only, m.
 * @property {number | null} [max_height] OOG zones only, m.
 * @property {number | null} [max_weight] OOG zones only, tonnes.
 */

/**
 * @typedef {object} UpdateYardZoneRequest
 * @property {string} code
 * @property {number} [total_power_plugs] REEFER zones only.
 * @property {string | null} [power_type] REEFER zones only.
 * @property {Array<string>} [imdg_classes] DANGEROUS_GOODS zones only; IMDG class codes, each at most once.
 * @property {number | null} [max_length] OOG zones only, m.
 * @property {number | null} [max_width] OOG zones only, m.
 * @property {number | null} [max_height] OOG zones only, m.
 * @property {number | null} [max_weight] OOG zones only, tonnes.
 * @property {string} version The zone's `version` as last read.
 */

/**
 * @typedef {object} CreateYardBlockRequest
 * @property {string} code Unique per zone.
 */

/**
 * @typedef {object} UpdateYardBlockRequest
 * @property {string} code
 * @property {string} version The block's `version` as last read.
 */

/**
 * bays x rows x tiers may not exceed 5000.
 * @typedef {object} YardBlockLayoutRequest
 * @property {number} bays
 * @property {number} rows
 * @property {number} tiers
 * @property {string} version The block's `version` as last read.
 */

/**
 * @typedef {object} YardStackStatusRequest
 * @property {number} bay
 * @property {number} row_no
 * @property {YardSlotStatus} status
 */

/**
 * @typedef {object} UpdateYardSlotRequest
 * @property {YardSlotStatus} status
 * @property {string} version The slot's `version` as last read.
 */

/**
 * @typedef {object} CreateTerminalRequest
 * @property {string} code
 * @property {string} name
 * @property {TerminalType} terminal_type
 * @property {GeoJsonPolygon | null} [boundary_coordinates]
 */

/**
 * @typedef {object} UpdateTerminalRequest
 * @property {string} [name]
 * @property {GeoJsonPolygon | null} [boundary_coordinates]
 * @property {string} version The terminal's `version` as last read.
 */

/**
 * @typedef {object} CreateBerthRequest
 * @property {string} code
 * @property {string | null} [name]
 * @property {number} length
 * @property {number} water_depth
 * @property {string} depth_datum
 * @property {number} max_vessel_loa Must not exceed `length`.
 * @property {number | null} [latitude]
 * @property {number | null} [longitude]
 * @property {Array<number>} terminal_ids
 */

/**
 * @typedef {object} UpdateBerthRequest
 * @property {string | null} [name]
 * @property {number} [length]
 * @property {number} [water_depth]
 * @property {string} [depth_datum]
 * @property {number} [max_vessel_loa]
 * @property {number | null} [latitude]
 * @property {number | null} [longitude]
 * @property {Array<number>} [terminal_ids]
 * @property {string} version The berth's `version` as last read.
 */

/**
 * @typedef {'SUBMITTED' | 'NEEDS_REVISION' | 'PRELIMINARY_APPROVED' | 'CUSTOMS_APPROVED' | 'ENTRY_WINDOW_CONFIRMED' | 'RECOMMENDATION_GENERATED' | 'PLAN_CONFIRMED' | 'PLAN_CANCELLED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'} BerthingRequestStatus
 */
export const BERTHING_REQUEST_STATUSS = Object.freeze([
  'SUBMITTED',
  'NEEDS_REVISION',
  'PRELIMINARY_APPROVED',
  'CUSTOMS_APPROVED',
  'ENTRY_WINDOW_CONFIRMED',
  'RECOMMENDATION_GENERATED',
  'PLAN_CONFIRMED',
  'PLAN_CANCELLED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
])

/**
 * @typedef {object} CargoLine
 * @property {number} cargo_type_id
 * @property {'DISCHARGE' | 'LOAD'} operation
 * @property {number} quantity At most 2 decimals.
 * @property {'TONNES' | 'CUBIC_METRES' | 'UNITS'} quantity_unit
 */

/**
 * @typedef {object} Vessel
 * @property {number} id
 * @property {string} imo_number
 * @property {{ id: number, code: string, name: string }} vessel_type
 * @property {string} name
 * @property {number} vessel_type_id
 * @property {number} loa Length overall in metres, above 0, at most 2 decimals.
 * @property {number} beam Breadth in metres, above 0 and below `loa`.
 * @property {number} max_draft Summer draught in metres, above 0.
 * @property {number | null} net_tonnage
 * @property {number | null} moulded_depth Metres, above 0.
 * @property {string} call_sign Radio call sign; required since DEC-64.
 * @property {string | null} flag_state ISO 3166-1 alpha-2.
 * @property {string} version
 */

/**
 * @typedef {object} ConfirmEntryWindowRequest
 * @property {number} window_id A window of the proposal, from `part1-result`.
 * @property {string} version The proposal's `version`, from `part1-result`.
 */

/**
 * The latest Part 1 run of a berthing request (P4-J1, CT-20).
 * @typedef {object} Part1Result
 * @property {{ id: number, status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'REPLACED', outcome: 'WINDOWS_FOUND' | 'NO_FEASIBLE_WINDOW' | 'ENV_DATA_UNAVAILABLE' | null, finished_at: DateTime | null }} run
 * @property {{ id: number, version: string, status: 'PROPOSED' | 'CONFIRMED' | 'REPLACED' | 'REJECTED', peak_congestion_score: number | null, confirmed_window_id: number | null } | null} proposal
 * @property {Array<{ id: number, window_start: DateTime, window_end: DateTime, confidence: number | null }>} windows By `window_start`.
 * @property {Array<{ period_start: DateTime, period_end: DateTime, limiting_constraint: { id: number, code: string } }>} blocked_periods By `period_start`.
 * @property {Array<{ kind: 'FORECAST' | 'TIDE', source: string, provider_rank: 'PRIMARY' | 'SECONDARY' | 'MANUAL' | null, pulled_at: DateTime, data_stale: boolean }>} data_sources Empty without a proposal; otherwise one `FORECAST` and one `TIDE` entry. The age is the time since `pulled_at`.
 */

/**
 * The answer to customs approval (P3-I7).
 * @typedef {BerthingRequest & { part1_run: { id: number, status: 'QUEUED', queued_at: DateTime } }} CustomsApprovalAccepted
 */

/**
 * @typedef {object} BerthingRequest
 * @property {number} id
 * @property {BerthingRequestStatus} status
 * @property {'MANUAL' | 'EXTERNAL'} source Requests created here are always `MANUAL` (FR-BR-04).
 * @property {number} requested_terminal_id
 * @property {DateTime} requested_eta
 * @property {number} arrival_draft Metres.
 * @property {number | null} departure_draft
 * @property {string | null} previous_port
 * @property {string | null} next_port
 * @property {number} block_coefficient
 * @property {number} gross_tonnage
 * @property {number} deadweight_tonnes
 * @property {number | null} loading_container_count
 * @property {string | null} egmsw_trip_number
 * @property {string | null} carrier_voyage_number The carrier's voyage number, upper case (DEC-64). Null only on requests stored before it was required.
 * @property {number | null} submitted_by
 * @property {DateTime} created_at
 * @property {string} version Opaque version token; send it back with every update.
 * @property {Vessel} vessel
 * @property {Array<CargoLine>} cargo
 * @property {{ id: number, code: string, name: string }} [requested_terminal] In the list and in `GET /berthing-requests/{berthingRequest}`.
 * @property {{ id: number, name: string } | null} [submitter] Who created the request (P-34 "created by"); in the list and in `GET /berthing-requests/{berthingRequest}`.
 * @property {Array<{ from_status: string | null, to_status: BerthingRequestStatus, changed_at: DateTime, note: string | null, changed_by: { id: number, name: string } | null }>} [status_history] The timeline, oldest first. In the response for one request (read, edit and decisions), not in the list.
 */

/**
 * A BAPLIE file. The storage path and the staged payload are never returned.
 * @typedef {object} BaplieFile
 * @property {number} id
 * @property {number} berthing_request_id
 * @property {number} vessel_id The vessel of the berthing request.
 * @property {string} file_hash_sha256
 * @property {'STAGED' | 'ACTIVE' | 'REPLACED' | 'WITHDRAWN'} status
 * @property {'PENDING' | 'PARSED' | 'FAILED' | 'QUARANTINED'} parse_status
 * @property {boolean} is_manually_corrected
 * @property {number} uploaded_by
 * @property {DateTime} uploaded_at
 * @property {string} version Opaque version token; send it back with every update.
 * @property {{ id: number, name: string }} [uploader] Present on the list and the single file, not on the upload and the withdraw.
 * @property {{ id: number, imo_number: string, name: string }} [vessel] Present on the list and the single file.
 * @property {{ status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'REPLACED', outcome: 'PARSED' | 'QUARANTINED' | 'REJECTED' | null, error_category: 'INVALID_ENVELOPE' | 'PRECONDITION_FAILED' | 'DATA_UNAVAILABLE' | 'CONFIGURATION_ERROR' | 'TIMEOUT' | 'INTERNAL_ERROR' | null, container_count: number | null, queued_at: DateTime, finished_at: string | null } | null} [latest_parse_run] The newest parse run; null before any run. Present on the list and the single file.
 * @property {{ error: number, warning: number }} [issue_counts] Present on the list and the single file.
 */

/**
 * @typedef {object} BaplieParseIssue
 * @property {number} id
 * @property {'ERROR' | 'WARNING'} severity
 * @property {string | null} segment_ref
 * @property {string} message The parser's English text, shown as it is.
 */

/**
 * @typedef {object} ConfirmPlanRequest
 * @property {string} version The `version` of the recommendation last read, not of the berthing request.
 * @property {number} recommendation_option_id
 */

/**
 * One row of the plans list (P-39). The components are not included.
 * @typedef {object} OperationalPlanSummary
 * @property {number} id
 * @property {DateTime} version
 * @property {'CONFIRMED' | 'CANCELLED' | 'COMPLETED'} status
 * @property {{ id: number, status: BerthingRequestStatus, carrier_voyage_number: string | null }} berthing_request
 * @property {{ id: number, imo_number: string, name: string }} vessel
 * @property {{ id: number, code: string, name: string }} terminal
 * @property {{ id: number, code: string, name: string | null } | null} berth
 * @property {DateTime | null} planned_start Planned start of the time at the berth.
 * @property {DateTime | null} planned_end
 * @property {{ id: number, name: string }} confirmed_by
 * @property {DateTime} confirmed_at
 */

/**
 * A confirmed plan with one component per booked resource (P4-L1, FR-PL-03).
 * @typedef {object} OperationalPlan
 * @property {number} id
 * @property {DateTime} version
 * @property {'CONFIRMED' | 'CANCELLED' | 'COMPLETED'} status
 * @property {number} berthing_request_id
 * @property {number} recommendation_id
 * @property {number} recommendation_option_id
 * @property {number} confirmed_by The user who confirmed it.
 * @property {DateTime} confirmed_at
 * @property {Array<{ id: number, component_type: 'BERTH' | 'PILOT' | 'TUG' | 'TERMINAL_OPS', berth_id: number | null, tugboat_id: number | null, terminal_id: number | null, planned_start: DateTime, planned_end: DateTime, reservation_state: 'RESERVED' | 'RELEASED' | 'CONSUMED' }>} components
 */

/**
 * @typedef {object} RegenerateRecommendationRequest
 * @property {string | null} version The `version` of the recommendation last read, not of the berthing request. Null when the request has no recommendation yet.
 * @property {string | null} [context_note] Kept in the logs of the solve only. It does not change the result.
 */

/**
 * @typedef {object} RecommendationRegenerationAccepted
 * @property {true} accepted
 */

/**
 * 409 VERSION_CONFLICT; `current` is the current recommendation, with nulls when the request has none.
 * @typedef {Problem & { current: { id: number | null, version: string | null } }} RecommendationVersionConflictProblem
 */

/**
 * One recommendation version of a berthing request with the latest solve (P4-K2, CT-20).
 * @typedef {object} Recommendation
 * @property {{ id: number, status: 'QUEUED' | 'RUNNING' | 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE' | 'ERROR', outcome: 'SOLVED' | 'FIFO_FALLBACK' | 'NO_FEASIBLE_PLAN' | 'NOT_SOLVED' | 'GENERATION_FAILED' | null, reason_code: string | null }} run
 * @property {number | null} recommendation_id
 * @property {string | null} version The CT-01 version token.
 * @property {number | null} version_no Number of the version within its request, from 1. Not sent back in writes.
 * @property {'PENDING_REVIEW' | 'CONFIRMED' | 'REJECTED' | 'INVALIDATED' | 'REPLACED' | 'MODIFIED_BY_STAFF' | null} status
 * @property {'AI' | 'FIFO' | null} source `FIFO` is the fallback after a solver technical failure.
 * @property {'INITIAL' | 'DELAY_REPLAN' | null} purpose
 * @property {Array<{ kind: string, constraint_type_code: string, detail: string }>} binding_constraints Why the latest solve found no plan for this request (CT-10); otherwise empty.
 * @property {Array<{ id: number, rank: number, berth: { id: number, code: string }, planned_start: DateTime, planned_end: DateTime, pilot: { id: number } | null, tugs: Array<{ id: number }>, service_time_method: 'FORMULA' | 'ML', service_time_p50_hours: number, service_time_p90_hours: number | null, delay_risk: number | null, objective_score: number | null, rationale: string | null, factors: Array<{ type: 'CONSTRAINT' | 'OBJECTIVE_TERM', code: string, value: number | null }> }>} options By `rank`.
 * @property {Array<{ recommendation_id: number, version_no: number, status: 'PENDING_REVIEW' | 'CONFIRMED' | 'REJECTED' | 'INVALIDATED' | 'REPLACED' | 'MODIFIED_BY_STAFF', source: 'AI' | 'FIFO', purpose: 'INITIAL' | 'DELAY_REPLAN', generated_at: DateTime }>} versions Every version of the request, newest first.
 */

/**
 * One manifest line. Commercially sensitive.
 * @typedef {object} ManifestContainer
 * @property {number} id
 * @property {number} baplie_file_id
 * @property {string} container_number
 * @property {{ code: string, length_ft: number, is_high_cube: boolean, type_group: 'GENERAL' | 'REEFER' | 'TANK' | 'OPEN_TOP' | 'FLAT_RACK' | 'VENTILATED' | 'BULK', is_reefer: boolean, teu_factor: number }} size_type
 * @property {'FULL' | 'EMPTY' | null} full_empty
 * @property {number | null} weight_kg
 * @property {string | null} imdg_class
 * @property {number | null} reefer_set_temperature
 * @property {{ bay: number | null, row: number | null, tier: number | null }} stowage
 * @property {string | null} port_of_load
 * @property {string | null} port_of_discharge
 * @property {{ front_cm: number | null, back_cm: number | null, right_cm: number | null, left_cm: number | null, height_cm: number | null } | null} oog The overhangs in cm; null when the line has none.
 */

/**
 * @typedef {object} WithdrawBaplieFileRequest
 * @property {string} version The `version` last read.
 */

/**
 * @typedef {object} UploadBaplieFileRequest
 * @property {string} file At most 10 MB; extension `.edi`, `.txt` or `.baplie`.
 * @property {number} [berthing_request_id] The request the file belongs to. Optional; without it the file header chooses the request (P3-H2).
 */

/**
 * @typedef {object} CreateBerthingRequestRequest
 * @property {{ imo_number: string, name: string, vessel_type_id: number, loa: number, beam: number, max_draft: number, net_tonnage?: number | null, moulded_depth?: number | null, call_sign: string, flag_state?: string | null }} vessel
 * @property {number} requested_terminal_id
 * @property {string} carrier_voyage_number The carrier's voyage number (BAPLIE `TDT` 8028 / `RFF+VON`), stored in upper case; one open request per vessel and number (DEC-64).
 * @property {string} requested_eta With `Z` or an offset; not older than the port setting `berthing_eta_past_tolerance_hours` allows, and before the year 9000.
 * @property {number} arrival_draft Metres, more than 0 and not more than the vessel's `max_draft`.
 * @property {number | null} [departure_draft]
 * @property {string | null} [previous_port] UN/LOCODE.
 * @property {string | null} [next_port]
 * @property {number} block_coefficient At most 3 decimals.
 * @property {number} gross_tonnage
 * @property {number} deadweight_tonnes
 * @property {number | null} [loading_container_count] Container ships only (DEC-28).
 * @property {string | null} [egmsw_trip_number] Unique among EGMSW trip numbers.
 * @property {Array<CargoLine> | null} [cargo] Required with at least one line unless the vessel is a container ship. A cargo type appears once per operation.
 */

/**
 * Only what changes, with the `version` last read.
 * @typedef {object} UpdateBerthingRequestRequest
 * @property {number} [requested_terminal_id]
 * @property {string} [carrier_voyage_number] The carrier's voyage number (BAPLIE `TDT` 8028 / `RFF+VON`), stored in upper case; one open request per vessel and number (DEC-64).
 * @property {string} [requested_eta] With `Z` or an offset; not older than the port setting `berthing_eta_past_tolerance_hours` allows, and before the year 9000.
 * @property {number} [arrival_draft] Metres, more than 0 and not more than the vessel's `max_draft`.
 * @property {number | null} [departure_draft]
 * @property {string | null} [previous_port] UN/LOCODE.
 * @property {string | null} [next_port]
 * @property {number} [block_coefficient] At most 3 decimals.
 * @property {number} [gross_tonnage]
 * @property {number} [deadweight_tonnes]
 * @property {number | null} [loading_container_count] Container ships only (DEC-28).
 * @property {string | null} [egmsw_trip_number] Unique among EGMSW trip numbers.
 * @property {Array<CargoLine> | null} [cargo] Required with at least one line unless the vessel is a container ship. A cargo type appears once per operation.
 * @property {string} version The `version` last read.
 */

/**
 * @typedef {object} BerthingRequestVersion
 * @property {string} version The `version` last read.
 */

/**
 * @typedef {object} EntryWindowReason
 * @property {string} version The `version` of the proposal in the Part 1 result.
 * @property {string} reason
 */

/**
 * @typedef {object} BerthingRequestReason
 * @property {string} reason
 * @property {string} version The `version` last read.
 */

/**
 * The port's profile (P-26). One row per port server.
 * @typedef {object} PortProfile
 * @property {number} id
 * @property {string} public_id The SaaS registry value; read-only.
 * @property {string | null} port_code UN/LOCODE; read-only.
 * @property {string} governorate_code ISO 3166-2:EG; read-only.
 * @property {string} name
 * @property {number} latitude
 * @property {number} longitude
 * @property {string} timezone IANA time zone.
 * @property {Record<string, unknown> | null} boundary_coordinates GeoJSON Polygon with [longitude, latitude] positions.
 * @property {string} version
 */

/**
 * @typedef {object} UpdatePortProfileRequest
 * @property {string} [name]
 * @property {number} [latitude]
 * @property {number} [longitude]
 * @property {string} [timezone]
 * @property {Record<string, unknown> | null} [boundary_coordinates] GeoJSON Polygon with closed rings of [longitude, latitude] positions.
 * @property {string} version The `version` last read.
 */

/**
 * @typedef {object} ChannelWaypoint
 * @property {number} sequence_order
 * @property {string} label
 * @property {number} latitude
 * @property {number} longitude
 */

/**
 * @typedef {object} NavigationChannel
 * @property {number} id
 * @property {string} name
 * @property {number} depth Controlling charted depth in metres, below `depth_datum`.
 * @property {string} depth_datum
 * @property {number} width Metres.
 * @property {number} speed_limit_knots
 * @property {boolean} is_active
 * @property {string} version
 * @property {Array<ChannelWaypoint>} waypoints
 */

/**
 * @typedef {object} NavigationChannelPage
 * @property {Array<NavigationChannel>} data
 * @property {PageMeta} meta
 */

/**
 * @typedef {object} ConstraintType
 * @property {number} id
 * @property {string} code
 * @property {'ENVIRONMENTAL' | 'UKC' | 'VESSEL_SAFETY'} category
 * @property {'KNOTS' | 'METRES_PER_SECOND' | 'METRES' | 'NAUTICAL_MILES' | 'PERCENT' | 'DEGREES' | 'MINUTES' | 'TONNES'} unit
 * @property {'MAX_ALLOWED' | 'MIN_REQUIRED'} comparator
 * @property {boolean} is_hard_safety_limit
 * @property {string | null} description
 * @property {boolean} [has_active_port_wide] In the list only. Whether a port-wide constraint of this type (every scope column null) is in force now.
 */

/**
 * @typedef {object} SafetyConstraint
 * @property {number} id
 * @property {number} constraint_type_id
 * @property {ConstraintType} [constraint_type]
 * @property {number | null} terminal_id Null = port-wide.
 * @property {number | null} berth_id
 * @property {number | null} vessel_type_id Null = all vessel types.
 * @property {string | null} imdg_class Null = any cargo.
 * @property {number | null} equipment_category_id
 * @property {number} value In the type's unit, at most 3 decimals.
 * @property {DateTime} active_from
 * @property {DateTime | null} active_to Exclusive end; null = open-ended.
 * @property {'ACTIVE' | 'UPCOMING' | 'EXPIRED'} state Computed against now; not stored.
 * @property {number} created_by
 * @property {string} version
 */

/**
 * @typedef {object} SafetyConstraintPage
 * @property {Array<SafetyConstraint>} data
 * @property {PageMeta} meta
 */

/**
 * @typedef {object} StoreSafetyConstraintRequest
 * @property {number} constraint_type_id
 * @property {number | null} [terminal_id]
 * @property {number | null} [berth_id]
 * @property {number | null} [vessel_type_id]
 * @property {string | null} [imdg_class]
 * @property {number | null} [equipment_category_id]
 * @property {number} value
 * @property {DateTime} active_from
 * @property {DateTime | null} [active_to]
 */

/**
 * @typedef {object} UpdateSafetyConstraintRequest
 * @property {number | null} [terminal_id]
 * @property {number | null} [berth_id]
 * @property {number | null} [vessel_type_id]
 * @property {string | null} [imdg_class]
 * @property {number | null} [equipment_category_id]
 * @property {number} [value]
 * @property {DateTime} [active_from]
 * @property {DateTime | null} [active_to]
 * @property {string} version
 */

/**
 * @typedef {object} CloseSafetyConstraintRequest
 * @property {DateTime} [active_to]
 * @property {string} version
 */

/**
 * @typedef {object} TideConstituentSet
 * @property {number} id
 * @property {string} version_label
 * @property {string} datum_reference
 * @property {string} valid_from
 * @property {boolean} is_active
 * @property {number} [constituents_count]
 */

/**
 * @typedef {object} StoreNavigationChannelRequest
 * @property {string} name
 * @property {number} depth Controlling charted depth in metres, below `depth_datum`.
 * @property {string} depth_datum
 * @property {number} width Metres.
 * @property {number} speed_limit_knots
 */

/**
 * @typedef {object} UpdateNavigationChannelRequest
 * @property {string} [name]
 * @property {number} [depth] Controlling charted depth in metres, below `depth_datum`.
 * @property {string} [depth_datum]
 * @property {number} [width] Metres.
 * @property {number} [speed_limit_knots]
 * @property {string} version The `version` last read.
 */

/**
 * @typedef {object} ReplaceChannelWaypointsRequest
 * @property {Array<{ label: string, latitude: number, longitude: number }>} waypoints The whole list in travel order.
 * @property {string} version The channel's `version` last read.
 */

/**
 * @typedef {object} PortSetting
 * @property {string} setting_key
 * @property {'INT' | 'DECIMAL' | 'BOOL' | 'STRING' | 'JSON'} value_type
 * @property {unknown} value Has the JSON type of `value_type`.
 * @property {number | null} min
 * @property {number | null} max
 * @property {string | null} description
 * @property {number | null} updated_by The user who last changed the value; null while it is the seeded default.
 * @property {string} version
 */

/**
 * @typedef {object} PortSettingPage
 * @property {Array<PortSetting>} data
 * @property {PageMeta} meta
 */

/**
 * @typedef {object} UpdatePortSettingRequest
 * @property {unknown} value The new value, with the JSON type of the setting's `value_type`.
 * @property {string} version The `version` last read.
 */

/**
 * @typedef {object} ProductivityProfile
 * @property {number} id
 * @property {number} terminal_id
 * @property {number | null} vessel_type_id Null is the terminal's default profile.
 * @property {number} productivity_rate Above 0, at most 2 decimals.
 * @property {'MOVES_PER_HOUR' | 'TONNES_PER_HOUR' | 'CUBIC_METRES_PER_HOUR' | 'UNITS_PER_HOUR'} rate_unit Only `MOVES_PER_HOUR` is accepted (container terminals).
 * @property {number} fixed_overhead_minutes
 * @property {string} valid_from
 * @property {string | null} valid_to Included in the period; null leaves it open.
 * @property {string} version
 */

/**
 * @typedef {object} ProductivityProfilePage
 * @property {Array<ProductivityProfile>} data
 * @property {PageMeta} meta
 */

/**
 * @typedef {object} StoreProductivityProfileRequest
 * @property {number | null} [vessel_type_id] Null is the terminal's default profile.
 * @property {number} productivity_rate Above 0, at most 2 decimals.
 * @property {'MOVES_PER_HOUR' | 'TONNES_PER_HOUR' | 'CUBIC_METRES_PER_HOUR' | 'UNITS_PER_HOUR'} rate_unit Only `MOVES_PER_HOUR` is accepted (container terminals).
 * @property {number} fixed_overhead_minutes
 * @property {string} valid_from
 * @property {string | null} [valid_to] Included in the period; null leaves it open.
 */

/**
 * @typedef {object} UpdateProductivityProfileRequest
 * @property {number | null} [vessel_type_id] Null is the terminal's default profile.
 * @property {number} [productivity_rate] Above 0, at most 2 decimals.
 * @property {'MOVES_PER_HOUR' | 'TONNES_PER_HOUR' | 'CUBIC_METRES_PER_HOUR' | 'UNITS_PER_HOUR'} [rate_unit] Only `MOVES_PER_HOUR` is accepted (container terminals).
 * @property {number} [fixed_overhead_minutes]
 * @property {string} [valid_from]
 * @property {string | null} [valid_to] Included in the period; null leaves it open.
 * @property {string} version The `version` last read.
 */

/**
 * @typedef {object} UpdateVesselRequest
 * @property {string} [name]
 * @property {number} [vessel_type_id]
 * @property {number} [loa] Length overall in metres, above 0, at most 2 decimals.
 * @property {number} [beam] Breadth in metres, above 0 and below `loa`.
 * @property {number} [max_draft] Summer draught in metres, above 0.
 * @property {number | null} [net_tonnage]
 * @property {number | null} [moulded_depth] Metres, above 0.
 * @property {string} [call_sign] May be corrected, never emptied (DEC-64).
 * @property {string | null} [flag_state] ISO 3166-1 alpha-2.
 * @property {string} version The `version` last read.
 */

/**
 * @typedef {'CREATE' | 'UPDATE' | 'DELETE' | 'STATUS_CHANGE' | 'SAFETY_EXCEPTION' | 'REJECTED_ATTEMPT'} AuditAction
 */
export const AUDIT_ACTIONS = Object.freeze([
  'CREATE',
  'UPDATE',
  'DELETE',
  'STATUS_CHANGE',
  'SAFETY_EXCEPTION',
  'REJECTED_ATTEMPT',
])

/**
 * One audit row. `before_state` and `after_state` hold the changed fields; CREATE has no before, DELETE no after, a refusal holds `route`, `status`, `code`, `reason` and `username` in `after_state`.
 * @typedef {object} AuditLogEntry
 * @property {number} id
 * @property {{ id: number, name: string, username: string } | null} actor Null for the system or a worker.
 * @property {string} entity_type
 * @property {number | null} entity_id
 * @property {AuditAction} action
 * @property {Record<string, unknown> | null} before_state
 * @property {Record<string, unknown> | null} after_state
 * @property {DateTime} occurred_at
 */

/**
 * A decimal with up to two places. Returned as a string with two places; sent as a string or a number.
 * @typedef {string} Decimal2
 */

/**
 * `tugboats.status` (CT-21). The Tug Manager sets AVAILABLE, MAINTENANCE or INACTIVE; BUSY comes from the tablet.
 * @typedef {'AVAILABLE' | 'BUSY' | 'MAINTENANCE' | 'INACTIVE'} TugboatStatus
 */
export const TUGBOAT_STATUSS = Object.freeze(['AVAILABLE', 'BUSY', 'MAINTENANCE', 'INACTIVE'])

/**
 * `tugboats.tug_power_unit` (CT-21). Only BOLLARD_PULL_TONNES is accepted on writes for now (DEC-20).
 * @typedef {'BOLLARD_PULL_TONNES' | 'HP' | 'KW'} TugPowerUnit
 */
export const TUG_POWER_UNITS = Object.freeze(['BOLLARD_PULL_TONNES', 'HP', 'KW'])

/**
 * `pilot_profiles.pilot_rank` (CT-21). FIRST is the most senior.
 * @typedef {'FIRST' | 'SECOND' | 'THIRD'} PilotRank
 */
export const PILOT_RANKS = Object.freeze(['FIRST', 'SECOND', 'THIRD'])

/**
 * @typedef {object} Tugboat
 * @property {number} id
 * @property {string} name
 * @property {Decimal2} tug_power
 * @property {TugPowerUnit} tug_power_unit
 * @property {Decimal2 | null} capacity
 * @property {TugboatStatus} status
 * @property {{ user_id: number, name: string, is_active: boolean } | null} tug_master The tug's one tug master, or null.
 * @property {string} version Opaque version token; send it back with every update.
 */

/**
 * @typedef {object} CreateTugboatRequest
 * @property {string} name Unique.
 * @property {Decimal2} tug_power
 * @property {'BOLLARD_PULL_TONNES'} tug_power_unit
 * @property {Decimal2 | null} [capacity]
 * @property {'AVAILABLE' | 'MAINTENANCE' | 'INACTIVE'} [status]
 */

/**
 * @typedef {object} UpdateTugboatRequest
 * @property {string} version The tug's `version` as last read.
 * @property {string} [name]
 * @property {Decimal2} [tug_power]
 * @property {'BOLLARD_PULL_TONNES'} [tug_power_unit]
 * @property {Decimal2 | null} [capacity]
 * @property {'AVAILABLE' | 'MAINTENANCE' | 'INACTIVE'} [status]
 */

/**
 * @typedef {object} TugMaster
 * @property {number} id The user id.
 * @property {string} name
 * @property {string} username
 * @property {string | null} phone
 * @property {boolean} is_active
 * @property {{ id: number, name: string, status: TugboatStatus } | null} tugboat The linked tug, or null when unassigned.
 * @property {string} version Opaque version token of the tug master profile; send it back with every update.
 */

/**
 * @typedef {TugMaster & { one_time_password: string }} CreatedTugMaster
 */

/**
 * @typedef {CreateUserRequest & { tugboat_id?: number | null }} CreateTugMasterRequest
 */

/**
 * @typedef {object} UpdateCrewMemberRequest
 * @property {string} version The `version` as last read.
 * @property {string} [name]
 * @property {string | null} [phone]
 */

/**
 * @typedef {object} AssignTugboatRequest
 * @property {string} version The tug master's `version` as last read.
 * @property {number | null} tugboat_id The tug, or null to unassign.
 */

/**
 * @typedef {object} Pilot
 * @property {number} id The user id.
 * @property {string} name
 * @property {string} username
 * @property {string | null} phone
 * @property {boolean} is_active
 * @property {PilotRank} pilot_rank
 * @property {string} version Opaque version token of the pilot profile; send it back with every update.
 */

/**
 * @typedef {Pilot & { one_time_password: string }} CreatedPilot
 */

/**
 * @typedef {CreateUserRequest & { pilot_rank: PilotRank }} CreatePilotRequest
 */

/**
 * @typedef {UpdateCrewMemberRequest & { pilot_rank?: PilotRank }} UpdatePilotRequest
 */

/**
 * @typedef {object} PilotRankLimit
 * @property {PilotRank} pilot_rank
 * @property {Decimal2 | null} max_vessel_loa Largest vessel LOA in metres this rank may pilot; null for no limit.
 * @property {string} version Opaque version token; send it back with every update.
 */

/**
 * @typedef {object} UpdatePilotRankLimitRequest
 * @property {string} version The limit's `version` as last read.
 * @property {Decimal2 | null} max_vessel_loa Greater than 0 and at most 99999.99, or null for no limit.
 */

/**
 * @typedef {object} PortShift
 * @property {number} id
 * @property {string} code
 * @property {string} name
 * @property {string} start_time Port local time, `HH:MM`.
 * @property {string} end_time Port local time, `HH:MM`; before `start_time` when the shift ends the next day.
 * @property {boolean} ends_next_day
 * @property {boolean} is_active
 * @property {string} version Opaque version token; send it back with every update.
 */

/**
 * @typedef {object} CreatePortShiftRequest
 * @property {string} code Unique.
 * @property {string} name
 * @property {string} start_time
 * @property {string} end_time Different from `start_time`.
 * @property {boolean} [is_active]
 */

/**
 * @typedef {object} UpdatePortShiftRequest
 * @property {string} version The shift's `version` as last read.
 * @property {string} [code]
 * @property {string} [name]
 * @property {string} [start_time]
 * @property {string} [end_time]
 * @property {boolean} [is_active]
 */

/**
 * @typedef {object} ShiftScheduleEntry
 * @property {number} id
 * @property {number} user_id
 * @property {string} name
 * @property {boolean} is_active Whether the person is active now; entries of a deactivated person are kept.
 * @property {string} shift_date Port-local date the shift starts on.
 * @property {{ id: number, code: string, start_time: string, end_time: string }} port_shift
 */

/**
 * @typedef {object} CreateShiftScheduleRequest
 * @property {Array<{ user_id: number, shift_date: string, port_shift_id: number }>} entries
 */

/**
 * @typedef {object} CreatedShiftScheduleEntries
 * @property {Array<ShiftScheduleEntry>} data
 */

// ---- Endpoints (paths are relative to /api/v1) ----

/**
 * Body of POST /auth/login.
 * @typedef {LoginRequest} AuthLoginBody
 */

/**
 * Answer of POST /auth/login (200).
 * @typedef {UserProfile} AuthLoginResponse
 */

/**
 * Body of POST /auth/mobile/login.
 * @typedef {MobileLoginRequest} AuthMobileLoginBody
 */

/**
 * Answer of POST /auth/mobile/login (200).
 * @typedef {MobileSignIn} AuthMobileLoginResponse
 */

/**
 * Answer of GET /auth/me (200).
 * @typedef {UserProfile} AuthMeResponse
 */

/**
 * Body of POST /auth/change-password.
 * @typedef {ChangePasswordRequest} AuthChangePasswordBody
 */

/**
 * Answer of POST /auth/change-password (200).
 * @typedef {UserProfile} AuthChangePasswordResponse
 */

/**
 * Query of GET /audit-logs.
 * @typedef {object} AuditLogsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {string} [entity_type] Table name of the changed record, for example `berths`.
 * @property {number} [entity_id] Id of the changed record. Use with `entity_type`.
 * @property {number} [actor_id] The user who made the change.
 * @property {AuditAction} [action]
 * @property {DateTime} [from] Rows at or after this instant. ISO 8601 with `Z` or an offset; a time without one is 422. Not after `to`.
 * @property {DateTime} [to] Rows at or before this instant. Same format as `from`.
 * @property {string} [q] Text search on the actor, a case-insensitive part of the username or name.
 */

/**
 * Answer of GET /audit-logs (200).
 * @typedef {object} AuditLogsListResponse
 * @property {Array<AuditLogEntry>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /broadcasting/auth.
 * @typedef {ChannelAuthRequest} AuthorizeMobileChannelBody
 */

/**
 * Answer of POST /broadcasting/auth (200).
 * @typedef {object} AuthorizeMobileChannelResponse
 * @property {string} auth The Reverb key and the signature, joined by a colon.
 */

/**
 * Query of GET /sync/changes.
 * @typedef {object} SyncChangesQuery
 * @property {string} [since] The `sync_token` of the last saved answer. An unreadable one is 422; call again without it.
 */

/**
 * Answer of GET /sync/changes (200).
 * @typedef {SyncChanges} SyncChangesResponse
 */

/**
 * Body of POST /sync/events.
 * @typedef {object} SendSyncEventsBody
 * @property {Array<SyncEvent>} events
 */

/**
 * Answer of POST /sync/events (200).
 * @typedef {object} SendSyncEventsResponse
 * @property {Array<SyncEventResult>} results
 */

/**
 * Query of GET /sync/events.
 * @typedef {object} ListSyncEventsQuery
 * @property {string} from
 * @property {string} to
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /sync/events (200).
 * @typedef {object} ListSyncEventsResponse
 * @property {Array<SyncEventHistory>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /users.
 * @typedef {object} UsersListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {'PORT_GM' | 'PORT_STAFF' | 'MARINE_SAFETY_OFFICER' | 'PILOTAGE_MANAGER' | 'PILOTAGE_OFFICER' | 'MARINE_PILOT' | 'TUG_MANAGER' | 'TUG_OFFICER' | 'TUG_MASTER' | 'TERMINAL_ADMIN' | 'TERMINAL_OFFICER' | 'TERMINAL_SUPERVISOR'} [role]
 * @property {number} [terminal_id] Users whose active role belongs to this terminal. A terminal without users is an empty page.
 * @property {boolean} [is_active]
 * @property {string} [q]
 */

/**
 * Answer of GET /users (200).
 * @typedef {object} UsersListResponse
 * @property {Array<User>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /users.
 * @typedef {CreateUserRequest} UsersCreateBody
 */

/**
 * Answer of POST /users (201).
 * @typedef {CreatedUser} UsersCreateResponse
 */

/**
 * Answer of GET /users/{user} (200).
 * @typedef {UserDetail} UsersShowResponse
 */

/**
 * Body of POST /users/{user}/deactivate.
 * @typedef {VersionRequest} UsersDeactivateBody
 */

/**
 * Answer of POST /users/{user}/deactivate (200).
 * @typedef {User} UsersDeactivateResponse
 */

/**
 * Body of POST /users/{user}/activate.
 * @typedef {VersionRequest} UsersActivateBody
 */

/**
 * Answer of POST /users/{user}/activate (200).
 * @typedef {User} UsersActivateResponse
 */

/**
 * Body of POST /users/{user}/roles.
 * @typedef {AssignRoleRequest} UsersAssignRoleBody
 */

/**
 * Answer of POST /users/{user}/roles (200).
 * @typedef {UserDetail} UsersAssignRoleResponse
 */

/**
 * Body of POST /users/{user}/roles/end.
 * @typedef {VersionRequest} UsersEndRoleBody
 */

/**
 * Answer of POST /users/{user}/roles/end (200).
 * @typedef {UserDetail} UsersEndRoleResponse
 */

/**
 * Query of GET /users/{user}/devices.
 * @typedef {object} UserDevicesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /users/{user}/devices (200).
 * @typedef {object} UserDevicesListResponse
 * @property {Array<UserDevice>} data
 * @property {PageMeta} meta
 */

/**
 * Answer of POST /users/{user}/devices/revoke-all (200).
 * @typedef {RevokeAllResult} UserDevicesRevokeAllResponse
 */

/**
 * Answer of POST /users/{user}/devices/{device}/revoke (200).
 * @typedef {UserDevice} UserDevicesRevokeResponse
 */

/**
 * Answer of POST /users/{user}/devices/{device}/restore (200).
 * @typedef {UserDevice} UserDevicesRestoreResponse
 */

/**
 * Query of GET /terminals.
 * @typedef {object} TerminalsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {'CONTAINER' | 'NON_CONTAINER'} [terminal_type]
 * @property {boolean} [is_active]
 * @property {string} [q]
 */

/**
 * Answer of GET /terminals (200).
 * @typedef {object} TerminalsListResponse
 * @property {Array<Terminal>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /terminals.
 * @typedef {CreateTerminalRequest} TerminalsCreateBody
 */

/**
 * Answer of POST /terminals (201).
 * @typedef {TerminalDetail} TerminalsCreateResponse
 */

/**
 * Answer of GET /terminals/{terminal} (200).
 * @typedef {TerminalDetail} TerminalsShowResponse
 */

/**
 * Body of PUT /terminals/{terminal}.
 * @typedef {UpdateTerminalRequest} TerminalsUpdateBody
 */

/**
 * Answer of PUT /terminals/{terminal} (200).
 * @typedef {TerminalDetail} TerminalsUpdateResponse
 */

/**
 * Body of POST /terminals/{terminal}/deactivate.
 * @typedef {VersionRequest} TerminalsDeactivateBody
 */

/**
 * Answer of POST /terminals/{terminal}/deactivate (200).
 * @typedef {TerminalDetail} TerminalsDeactivateResponse
 */

/**
 * Body of POST /terminals/{terminal}/activate.
 * @typedef {VersionRequest} TerminalsActivateBody
 */

/**
 * Answer of POST /terminals/{terminal}/activate (200).
 * @typedef {TerminalDetail} TerminalsActivateResponse
 */

/**
 * Query of GET /berths.
 * @typedef {object} BerthsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {'ACTIVE' | 'MAINTENANCE' | 'INACTIVE'} [status]
 * @property {number} [terminal_id]
 * @property {string} [q]
 */

/**
 * Answer of GET /berths (200).
 * @typedef {object} BerthsListResponse
 * @property {Array<Berth>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /berths.
 * @typedef {CreateBerthRequest} BerthsCreateBody
 */

/**
 * Answer of POST /berths (201).
 * @typedef {Berth} BerthsCreateResponse
 */

/**
 * Answer of GET /berths/{berth} (200).
 * @typedef {Berth} BerthsShowResponse
 */

/**
 * Body of PUT /berths/{berth}.
 * @typedef {UpdateBerthRequest} BerthsUpdateBody
 */

/**
 * Answer of PUT /berths/{berth} (200).
 * @typedef {Berth} BerthsUpdateResponse
 */

/**
 * Body of POST /berths/{berth}/deactivate.
 * @typedef {VersionRequest} BerthsDeactivateBody
 */

/**
 * Answer of POST /berths/{berth}/deactivate (200).
 * @typedef {Berth} BerthsDeactivateResponse
 */

/**
 * Body of POST /berths/{berth}/activate.
 * @typedef {VersionRequest} BerthsActivateBody
 */

/**
 * Answer of POST /berths/{berth}/activate (200).
 * @typedef {Berth} BerthsActivateResponse
 */

/**
 * Body of POST /berths/{berth}/maintenance.
 * @typedef {VersionRequest} BerthsMaintenanceBody
 */

/**
 * Answer of POST /berths/{berth}/maintenance (200).
 * @typedef {Berth} BerthsMaintenanceResponse
 */

/**
 * Query of GET /equipment-categories.
 * @typedef {object} EquipmentCategoriesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /equipment-categories (200).
 * @typedef {object} EquipmentCategoriesListResponse
 * @property {Array<EquipmentCategory>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /capability-types.
 * @typedef {object} CapabilityTypesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /capability-types (200).
 * @typedef {object} CapabilityTypesListResponse
 * @property {Array<CapabilityType>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /vessel-types.
 * @typedef {object} VesselTypesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /vessel-types (200).
 * @typedef {object} VesselTypesListResponse
 * @property {Array<VesselType>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /cargo-types.
 * @typedef {object} CargoTypesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {number} [terminal_id] Only the cargo types this terminal handles. An unknown terminal is 422.
 */

/**
 * Answer of GET /cargo-types (200).
 * @typedef {object} CargoTypesListResponse
 * @property {Array<CargoType>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /terminals/{terminal}/operations-tasks.
 * @typedef {object} TerminalOperationsTasksListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {'open' | 'done'} [state]
 * @property {number} [supervisor_user_id]
 * @property {0 | 1} [unassigned] `1` for the tasks with nobody on them, `0` for the others.
 */

/**
 * Answer of GET /terminals/{terminal}/operations-tasks (200).
 * @typedef {object} TerminalOperationsTasksListResponse
 * @property {Array<YardTask>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /terminals/{terminal}/supervisors.
 * @typedef {object} TerminalSupervisorsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {DateTime} [at] The time that `on_shift` is about; now when left out. For a ship that comes later, its `planned_start`.
 */

/**
 * Answer of GET /terminals/{terminal}/supervisors (200).
 * @typedef {object} TerminalSupervisorsListResponse
 * @property {Array<TerminalSupervisor>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /terminals/{terminal}/supervisor-assignments.
 * @typedef {AssignSupervisorRequest} TerminalSupervisorAssignmentsCreateBody
 */

/**
 * Answer of POST /terminals/{terminal}/supervisor-assignments (200).
 * @typedef {object} TerminalSupervisorAssignmentsCreateResponse
 * @property {Array<YardTask>} data
 */

/**
 * Query of GET /terminals/{terminal}/supervisor-schedules.
 * @typedef {object} TerminalSupervisorSchedulesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {string} from First port-local date, `YYYY-MM-DD`.
 * @property {string} to Last port-local date, on or after `from`, less than 62 days later.
 * @property {number} [user_id]
 * @property {number} [port_shift_id]
 */

/**
 * Answer of GET /terminals/{terminal}/supervisor-schedules (200).
 * @typedef {object} TerminalSupervisorSchedulesListResponse
 * @property {Array<ShiftScheduleEntry>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /terminals/{terminal}/supervisor-schedules.
 * @typedef {CreateShiftScheduleRequest} TerminalSupervisorSchedulesCreateBody
 */

/**
 * Answer of POST /terminals/{terminal}/supervisor-schedules (201).
 * @typedef {CreatedShiftScheduleEntries} TerminalSupervisorSchedulesCreateResponse
 */

/**
 * Query of GET /terminals/{terminal}/equipment.
 * @typedef {object} TerminalEquipmentListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {number} [equipment_category_id]
 */

/**
 * Answer of GET /terminals/{terminal}/equipment (200).
 * @typedef {object} TerminalEquipmentListResponse
 * @property {Array<Equipment>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /terminals/{terminal}/equipment.
 * @typedef {CreateEquipmentRequest} TerminalEquipmentCreateBody
 */

/**
 * Answer of POST /terminals/{terminal}/equipment (201).
 * @typedef {Equipment} TerminalEquipmentCreateResponse
 */

/**
 * Answer of GET /terminals/{terminal}/equipment/{equipment} (200).
 * @typedef {Equipment} TerminalEquipmentShowResponse
 */

/**
 * Body of PUT /terminals/{terminal}/equipment/{equipment}.
 * @typedef {UpdateEquipmentRequest} TerminalEquipmentUpdateBody
 */

/**
 * Answer of PUT /terminals/{terminal}/equipment/{equipment} (200).
 * @typedef {Equipment} TerminalEquipmentUpdateResponse
 */

/**
 * Query of GET /yard-zone-types.
 * @typedef {object} YardZoneTypesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /yard-zone-types (200).
 * @typedef {object} YardZoneTypesListResponse
 * @property {Array<YardZoneType>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /imdg-classes.
 * @typedef {object} ImdgClassesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /imdg-classes (200).
 * @typedef {object} ImdgClassesListResponse
 * @property {Array<ImdgClass>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /terminals/{terminal}/yards.
 * @typedef {object} TerminalYardsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /terminals/{terminal}/yards (200).
 * @typedef {object} TerminalYardsListResponse
 * @property {Array<ContainerYard>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /terminals/{terminal}/yards.
 * @typedef {CreateContainerYardRequest} TerminalYardsCreateBody
 */

/**
 * Answer of POST /terminals/{terminal}/yards (201).
 * @typedef {ContainerYard} TerminalYardsCreateResponse
 */

/**
 * Answer of GET /terminals/{terminal}/yards/{containerYard} (200).
 * @typedef {ContainerYard} TerminalYardsShowResponse
 */

/**
 * Body of PUT /terminals/{terminal}/yards/{containerYard}.
 * @typedef {UpdateContainerYardRequest} TerminalYardsUpdateBody
 */

/**
 * Answer of PUT /terminals/{terminal}/yards/{containerYard} (200).
 * @typedef {ContainerYard} TerminalYardsUpdateResponse
 */

/**
 * Query of GET /terminals/{terminal}/yards/{containerYard}/zones.
 * @typedef {object} YardZonesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /terminals/{terminal}/yards/{containerYard}/zones (200).
 * @typedef {object} YardZonesListResponse
 * @property {Array<YardZone>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /terminals/{terminal}/yards/{containerYard}/zones.
 * @typedef {CreateYardZoneRequest} YardZonesCreateBody
 */

/**
 * Answer of POST /terminals/{terminal}/yards/{containerYard}/zones (201).
 * @typedef {YardZone} YardZonesCreateResponse
 */

/**
 * Answer of GET /terminals/{terminal}/yard-zones/{yardZone} (200).
 * @typedef {YardZone} YardZonesShowResponse
 */

/**
 * Body of PUT /terminals/{terminal}/yard-zones/{yardZone}.
 * @typedef {UpdateYardZoneRequest} YardZonesUpdateBody
 */

/**
 * Answer of PUT /terminals/{terminal}/yard-zones/{yardZone} (200).
 * @typedef {YardZone} YardZonesUpdateResponse
 */

/**
 * Body of DELETE /terminals/{terminal}/yard-zones/{yardZone}.
 * @typedef {VersionRequest} YardZonesDeleteBody
 */

/**
 * Query of GET /terminals/{terminal}/yard-zones/{yardZone}/blocks.
 * @typedef {object} YardBlocksListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /terminals/{terminal}/yard-zones/{yardZone}/blocks (200).
 * @typedef {object} YardBlocksListResponse
 * @property {Array<YardBlock>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /terminals/{terminal}/yard-zones/{yardZone}/blocks.
 * @typedef {CreateYardBlockRequest} YardBlocksCreateBody
 */

/**
 * Answer of POST /terminals/{terminal}/yard-zones/{yardZone}/blocks (201).
 * @typedef {YardBlock} YardBlocksCreateResponse
 */

/**
 * Answer of GET /terminals/{terminal}/yard-blocks/{yardBlock} (200).
 * @typedef {YardBlock} YardBlocksShowResponse
 */

/**
 * Body of PUT /terminals/{terminal}/yard-blocks/{yardBlock}.
 * @typedef {UpdateYardBlockRequest} YardBlocksUpdateBody
 */

/**
 * Answer of PUT /terminals/{terminal}/yard-blocks/{yardBlock} (200).
 * @typedef {YardBlock} YardBlocksUpdateResponse
 */

/**
 * Body of DELETE /terminals/{terminal}/yard-blocks/{yardBlock}.
 * @typedef {VersionRequest} YardBlocksDeleteBody
 */

/**
 * Body of PUT /terminals/{terminal}/yard-blocks/{yardBlock}/layout.
 * @typedef {YardBlockLayoutRequest} YardBlocksLayoutBody
 */

/**
 * Answer of PUT /terminals/{terminal}/yard-blocks/{yardBlock}/layout (200).
 * @typedef {YardBlock} YardBlocksLayoutResponse
 */

/**
 * Query of GET /terminals/{terminal}/yard-blocks/{yardBlock}/slots.
 * @typedef {object} YardSlotsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {number} [bay]
 * @property {number} [row_no]
 * @property {number} [tier]
 * @property {YardSlotStatus} [status]
 */

/**
 * Answer of GET /terminals/{terminal}/yard-blocks/{yardBlock}/slots (200).
 * @typedef {object} YardSlotsListResponse
 * @property {Array<YardSlot>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /terminals/{terminal}/yard-blocks/{yardBlock}/stack-status.
 * @typedef {YardStackStatusRequest} YardStackStatusBody
 */

/**
 * Answer of POST /terminals/{terminal}/yard-blocks/{yardBlock}/stack-status (200).
 * @typedef {object} YardStackStatusResponse
 * @property {Array<YardSlot>} data
 */

/**
 * Body of PUT /terminals/{terminal}/yard-slots/{yardSlot}.
 * @typedef {UpdateYardSlotRequest} YardSlotsUpdateBody
 */

/**
 * Answer of PUT /terminals/{terminal}/yard-slots/{yardSlot} (200).
 * @typedef {YardSlot} YardSlotsUpdateResponse
 */

/**
 * Query of GET /tugboats.
 * @typedef {object} TugboatsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {TugboatStatus} [status]
 */

/**
 * Answer of GET /tugboats (200).
 * @typedef {object} TugboatsListResponse
 * @property {Array<Tugboat>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /tugboats.
 * @typedef {CreateTugboatRequest} TugboatsCreateBody
 */

/**
 * Answer of POST /tugboats (201).
 * @typedef {Tugboat} TugboatsCreateResponse
 */

/**
 * Answer of GET /tugboats/{tugboat} (200).
 * @typedef {Tugboat} TugboatsShowResponse
 */

/**
 * Body of PATCH /tugboats/{tugboat}.
 * @typedef {UpdateTugboatRequest} TugboatsUpdateBody
 */

/**
 * Answer of PATCH /tugboats/{tugboat} (200).
 * @typedef {Tugboat} TugboatsUpdateResponse
 */

/**
 * Query of GET /tug-masters.
 * @typedef {object} TugMastersListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {boolean} [is_active]
 * @property {string} [q] Part of the name or username.
 */

/**
 * Answer of GET /tug-masters (200).
 * @typedef {object} TugMastersListResponse
 * @property {Array<TugMaster>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /tug-masters.
 * @typedef {CreateTugMasterRequest} TugMastersCreateBody
 */

/**
 * Answer of POST /tug-masters (201).
 * @typedef {CreatedTugMaster} TugMastersCreateResponse
 */

/**
 * Answer of GET /tug-masters/{tugMaster} (200).
 * @typedef {TugMaster} TugMastersShowResponse
 */

/**
 * Body of PATCH /tug-masters/{tugMaster}.
 * @typedef {UpdateCrewMemberRequest} TugMastersUpdateBody
 */

/**
 * Answer of PATCH /tug-masters/{tugMaster} (200).
 * @typedef {TugMaster} TugMastersUpdateResponse
 */

/**
 * Body of PUT /tug-masters/{tugMaster}/tugboat.
 * @typedef {AssignTugboatRequest} TugMastersAssignTugboatBody
 */

/**
 * Answer of PUT /tug-masters/{tugMaster}/tugboat (200).
 * @typedef {TugMaster} TugMastersAssignTugboatResponse
 */

/**
 * Body of POST /tug-masters/{tugMaster}/deactivate.
 * @typedef {VersionRequest} TugMastersDeactivateBody
 */

/**
 * Answer of POST /tug-masters/{tugMaster}/deactivate (200).
 * @typedef {TugMaster} TugMastersDeactivateResponse
 */

/**
 * Body of POST /tug-masters/{tugMaster}/activate.
 * @typedef {VersionRequest} TugMastersActivateBody
 */

/**
 * Answer of POST /tug-masters/{tugMaster}/activate (200).
 * @typedef {TugMaster} TugMastersActivateResponse
 */

/**
 * Query of GET /tug-master-schedules.
 * @typedef {object} TugMasterSchedulesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {string} from First port-local date, `YYYY-MM-DD`.
 * @property {string} to Last port-local date, on or after `from`, less than 62 days later.
 * @property {number} [user_id]
 * @property {number} [port_shift_id]
 */

/**
 * Answer of GET /tug-master-schedules (200).
 * @typedef {object} TugMasterSchedulesListResponse
 * @property {Array<ShiftScheduleEntry>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /tug-master-schedules.
 * @typedef {CreateShiftScheduleRequest} TugMasterSchedulesCreateBody
 */

/**
 * Answer of POST /tug-master-schedules (201).
 * @typedef {CreatedShiftScheduleEntries} TugMasterSchedulesCreateResponse
 */

/**
 * Query of GET /pilots.
 * @typedef {object} PilotsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {boolean} [is_active]
 * @property {string} [q] Part of the name or username.
 * @property {PilotRank} [pilot_rank]
 */

/**
 * Answer of GET /pilots (200).
 * @typedef {object} PilotsListResponse
 * @property {Array<Pilot>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /pilots.
 * @typedef {CreatePilotRequest} PilotsCreateBody
 */

/**
 * Answer of POST /pilots (201).
 * @typedef {CreatedPilot} PilotsCreateResponse
 */

/**
 * Answer of GET /pilots/{pilot} (200).
 * @typedef {Pilot} PilotsShowResponse
 */

/**
 * Body of PATCH /pilots/{pilot}.
 * @typedef {UpdatePilotRequest} PilotsUpdateBody
 */

/**
 * Answer of PATCH /pilots/{pilot} (200).
 * @typedef {Pilot} PilotsUpdateResponse
 */

/**
 * Body of POST /pilots/{pilot}/deactivate.
 * @typedef {VersionRequest} PilotsDeactivateBody
 */

/**
 * Answer of POST /pilots/{pilot}/deactivate (200).
 * @typedef {Pilot} PilotsDeactivateResponse
 */

/**
 * Body of POST /pilots/{pilot}/activate.
 * @typedef {VersionRequest} PilotsActivateBody
 */

/**
 * Answer of POST /pilots/{pilot}/activate (200).
 * @typedef {Pilot} PilotsActivateResponse
 */

/**
 * Query of GET /pilot-schedules.
 * @typedef {object} PilotSchedulesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {string} from First port-local date, `YYYY-MM-DD`.
 * @property {string} to Last port-local date, on or after `from`, less than 62 days later.
 * @property {number} [user_id]
 * @property {number} [port_shift_id]
 */

/**
 * Answer of GET /pilot-schedules (200).
 * @typedef {object} PilotSchedulesListResponse
 * @property {Array<ShiftScheduleEntry>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /pilot-schedules.
 * @typedef {CreateShiftScheduleRequest} PilotSchedulesCreateBody
 */

/**
 * Answer of POST /pilot-schedules (201).
 * @typedef {CreatedShiftScheduleEntries} PilotSchedulesCreateResponse
 */

/**
 * Query of GET /pilot-rank-limits.
 * @typedef {object} PilotRankLimitsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /pilot-rank-limits (200).
 * @typedef {object} PilotRankLimitsListResponse
 * @property {Array<PilotRankLimit>} data
 * @property {PageMeta} meta
 */

/**
 * Body of PATCH /pilot-rank-limits/{pilotRankLimit}.
 * @typedef {UpdatePilotRankLimitRequest} PilotRankLimitsUpdateBody
 */

/**
 * Answer of PATCH /pilot-rank-limits/{pilotRankLimit} (200).
 * @typedef {PilotRankLimit} PilotRankLimitsUpdateResponse
 */

/**
 * Query of GET /port-shifts.
 * @typedef {object} PortShiftsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /port-shifts (200).
 * @typedef {object} PortShiftsListResponse
 * @property {Array<PortShift>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /port-shifts.
 * @typedef {CreatePortShiftRequest} PortShiftsCreateBody
 */

/**
 * Answer of POST /port-shifts (201).
 * @typedef {PortShift} PortShiftsCreateResponse
 */

/**
 * Body of PATCH /port-shifts/{portShift}.
 * @typedef {UpdatePortShiftRequest} PortShiftsUpdateBody
 */

/**
 * Answer of PATCH /port-shifts/{portShift} (200).
 * @typedef {PortShift} PortShiftsUpdateResponse
 */

/**
 * Query of GET /berthing-requests.
 * @typedef {object} BerthingRequestsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {BerthingRequestStatus} [status]
 * @property {number} [terminal_id]
 * @property {number} [vessel_id]
 * @property {string} [q]
 * @property {string} [carrier_voyage_number] Exact match in any case (DEC-64).
 * @property {DateTime} [eta_from]
 * @property {DateTime} [eta_to]
 */

/**
 * Answer of GET /berthing-requests (200).
 * @typedef {object} BerthingRequestsListResponse
 * @property {Array<BerthingRequest>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /berthing-requests.
 * @typedef {CreateBerthingRequestRequest} BerthingRequestsCreateBody
 */

/**
 * Answer of POST /berthing-requests (201).
 * @typedef {BerthingRequest} BerthingRequestsCreateResponse
 */

/**
 * Answer of GET /berthing-requests/{berthingRequest} (200).
 * @typedef {BerthingRequest} BerthingRequestsShowResponse
 */

/**
 * Body of PUT /berthing-requests/{berthingRequest}.
 * @typedef {UpdateBerthingRequestRequest} BerthingRequestsUpdateBody
 */

/**
 * Answer of PUT /berthing-requests/{berthingRequest} (200).
 * @typedef {BerthingRequest} BerthingRequestsUpdateResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/preliminary-approval.
 * @typedef {BerthingRequestVersion} BerthingRequestsApproveBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/preliminary-approval (200).
 * @typedef {BerthingRequest} BerthingRequestsApproveResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/customs-approval.
 * @typedef {BerthingRequestVersion} BerthingRequestsCustomsApprovalBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/customs-approval (202).
 * @typedef {CustomsApprovalAccepted} BerthingRequestsCustomsApprovalResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/return.
 * @typedef {BerthingRequestReason} BerthingRequestsReturnBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/return (200).
 * @typedef {BerthingRequest} BerthingRequestsReturnResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/resubmit.
 * @typedef {BerthingRequestVersion} BerthingRequestsResubmitBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/resubmit (200).
 * @typedef {BerthingRequest} BerthingRequestsResubmitResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/reject.
 * @typedef {BerthingRequestReason} BerthingRequestsRejectBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/reject (200).
 * @typedef {BerthingRequest} BerthingRequestsRejectResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/cancel.
 * @typedef {BerthingRequestReason} BerthingRequestsCancelBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/cancel (200).
 * @typedef {BerthingRequest} BerthingRequestsCancelResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/departure.
 * @typedef {object} BerthingRequestsDepartureBody
 * @property {string} version
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/departure (200).
 * @typedef {BerthingRequest} BerthingRequestsDepartureResponse
 */

/**
 * Query of GET /baplie-files.
 * @typedef {object} BaplieFilesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {number} [berthing_request_id]
 * @property {number} [vessel_id]
 * @property {'STAGED' | 'ACTIVE' | 'REPLACED' | 'WITHDRAWN'} [status]
 * @property {'PENDING' | 'PARSED' | 'FAILED' | 'QUARANTINED'} [parse_status]
 */

/**
 * Answer of GET /baplie-files (200).
 * @typedef {object} BaplieFilesListResponse
 * @property {Array<BaplieFile>} data
 * @property {PageMeta} meta
 */

/**
 * Answer of POST /baplie-files (201).
 * @typedef {BaplieFile} BaplieFilesUploadResponse
 */

/**
 * Answer of GET /system/info (200).
 * @typedef {SystemInfo} SystemInfoResponse
 */

/**
 * Answer of GET /port-profile (200).
 * @typedef {PortProfile} PortProfileShowResponse
 */

/**
 * Body of PUT /port-profile/{portProfile}.
 * @typedef {UpdatePortProfileRequest} PortProfileUpdateBody
 */

/**
 * Answer of PUT /port-profile/{portProfile} (200).
 * @typedef {PortProfile} PortProfileUpdateResponse
 */

/**
 * Query of GET /navigation-channels.
 * @typedef {object} NavigationChannelsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {boolean} [is_active]
 */

/**
 * Answer of GET /navigation-channels (200).
 * @typedef {NavigationChannelPage} NavigationChannelsListResponse
 */

/**
 * Body of POST /navigation-channels.
 * @typedef {StoreNavigationChannelRequest} NavigationChannelsCreateBody
 */

/**
 * Answer of POST /navigation-channels (201).
 * @typedef {NavigationChannel} NavigationChannelsCreateResponse
 */

/**
 * Body of PUT /navigation-channels/{channel}.
 * @typedef {UpdateNavigationChannelRequest} NavigationChannelsUpdateBody
 */

/**
 * Answer of PUT /navigation-channels/{channel} (200).
 * @typedef {NavigationChannel} NavigationChannelsUpdateResponse
 */

/**
 * Body of POST /navigation-channels/{channel}/deactivate.
 * @typedef {VersionRequest} NavigationChannelsDeactivateBody
 */

/**
 * Answer of POST /navigation-channels/{channel}/deactivate (200).
 * @typedef {NavigationChannel} NavigationChannelsDeactivateResponse
 */

/**
 * Body of POST /navigation-channels/{channel}/activate.
 * @typedef {VersionRequest} NavigationChannelsActivateBody
 */

/**
 * Answer of POST /navigation-channels/{channel}/activate (200).
 * @typedef {NavigationChannel} NavigationChannelsActivateResponse
 */

/**
 * Body of PUT /navigation-channels/{channel}/waypoints.
 * @typedef {ReplaceChannelWaypointsRequest} NavigationChannelsReplaceWaypointsBody
 */

/**
 * Answer of PUT /navigation-channels/{channel}/waypoints (200).
 * @typedef {NavigationChannel} NavigationChannelsReplaceWaypointsResponse
 */

/**
 * Query of GET /port-settings.
 * @typedef {object} PortSettingsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /port-settings (200).
 * @typedef {PortSettingPage} PortSettingsListResponse
 */

/**
 * Body of PUT /port-settings/{setting}.
 * @typedef {UpdatePortSettingRequest} PortSettingsUpdateBody
 */

/**
 * Answer of PUT /port-settings/{setting} (200).
 * @typedef {PortSetting} PortSettingsUpdateResponse
 */

/**
 * Query of GET /terminals/{terminal}/productivity-profiles.
 * @typedef {object} ProductivityProfilesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /terminals/{terminal}/productivity-profiles (200).
 * @typedef {ProductivityProfilePage} ProductivityProfilesListResponse
 */

/**
 * Body of POST /terminals/{terminal}/productivity-profiles.
 * @typedef {StoreProductivityProfileRequest} ProductivityProfilesCreateBody
 */

/**
 * Answer of POST /terminals/{terminal}/productivity-profiles (201).
 * @typedef {ProductivityProfile} ProductivityProfilesCreateResponse
 */

/**
 * Body of PUT /terminals/{terminal}/productivity-profiles/{terminalProductivityProfile}.
 * @typedef {UpdateProductivityProfileRequest} ProductivityProfilesUpdateBody
 */

/**
 * Answer of PUT /terminals/{terminal}/productivity-profiles/{terminalProductivityProfile} (200).
 * @typedef {ProductivityProfile} ProductivityProfilesUpdateResponse
 */

/**
 * Query of GET /vessels.
 * @typedef {object} VesselsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {string} [imo_number] Exact IMO number, 7 digits without the "IMO" prefix.
 * @property {string} [q]
 */

/**
 * Answer of GET /vessels (200).
 * @typedef {object} VesselsListResponse
 * @property {Array<Vessel>} data
 * @property {PageMeta} meta
 */

/**
 * Answer of GET /vessels/{vessel} (200).
 * @typedef {Vessel} VesselsShowResponse
 */

/**
 * Body of PUT /vessels/{vessel}.
 * @typedef {UpdateVesselRequest} VesselsUpdateBody
 */

/**
 * Answer of PUT /vessels/{vessel} (200).
 * @typedef {Vessel} VesselsUpdateResponse
 */

/**
 * Query of GET /constraint-types.
 * @typedef {object} ConstraintTypesListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /constraint-types (200).
 * @typedef {object} ConstraintTypesListResponse
 * @property {Array<ConstraintType>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /safety-constraints.
 * @typedef {object} SafetyConstraintsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {'ACTIVE' | 'UPCOMING' | 'EXPIRED'} [state]
 * @property {number} [constraint_type_id]
 * @property {number} [terminal_id]
 * @property {number} [berth_id]
 */

/**
 * Answer of GET /safety-constraints (200).
 * @typedef {SafetyConstraintPage} SafetyConstraintsListResponse
 */

/**
 * Body of POST /safety-constraints.
 * @typedef {StoreSafetyConstraintRequest} SafetyConstraintsCreateBody
 */

/**
 * Answer of POST /safety-constraints (201).
 * @typedef {SafetyConstraint} SafetyConstraintsCreateResponse
 */

/**
 * Answer of GET /safety-constraints/{safetyConstraint} (200).
 * @typedef {SafetyConstraint} SafetyConstraintsShowResponse
 */

/**
 * Body of PUT /safety-constraints/{safetyConstraint}.
 * @typedef {UpdateSafetyConstraintRequest} SafetyConstraintsUpdateBody
 */

/**
 * Answer of PUT /safety-constraints/{safetyConstraint} (200).
 * @typedef {SafetyConstraint} SafetyConstraintsUpdateResponse
 */

/**
 * Body of POST /safety-constraints/{safetyConstraint}/close.
 * @typedef {CloseSafetyConstraintRequest} SafetyConstraintsCloseBody
 */

/**
 * Answer of POST /safety-constraints/{safetyConstraint}/close (200).
 * @typedef {SafetyConstraint} SafetyConstraintsCloseResponse
 */

/**
 * Query of GET /tide-constituent-sets.
 * @typedef {object} TideConstituentSetsListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 */

/**
 * Answer of GET /tide-constituent-sets (200).
 * @typedef {object} TideConstituentSetsListResponse
 * @property {Array<TideConstituentSet>} data
 * @property {PageMeta} meta
 */

/**
 * Answer of POST /tide-constituent-sets/{tideConstituentSet}/activate (200).
 * @typedef {TideConstituentSet} TideConstituentSetsActivateResponse
 */

/**
 * Answer of GET /baplie-files/{baplieFile} (200).
 * @typedef {BaplieFile} BaplieFilesShowResponse
 */

/**
 * Query of GET /baplie-files/{baplieFile}/issues.
 * @typedef {object} BaplieFilesIssuesQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {'ERROR' | 'WARNING'} [severity]
 */

/**
 * Answer of GET /baplie-files/{baplieFile}/issues (200).
 * @typedef {object} BaplieFilesIssuesResponse
 * @property {Array<BaplieParseIssue>} data
 * @property {PageMeta} meta
 */

/**
 * Answer of GET /berthing-requests/{berthingRequest}/part1-result (200).
 * @typedef {Part1Result} BerthingRequestPart1ResultResponse
 */

/**
 * Body of POST /entry-window-proposals/{entryWindowProposal}/reject.
 * @typedef {EntryWindowReason} EntryWindowProposalsRejectBody
 */

/**
 * Answer of POST /entry-window-proposals/{entryWindowProposal}/reject (200).
 * @typedef {Part1Result} EntryWindowProposalsRejectResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/recompute-windows.
 * @typedef {BerthingRequestVersion} BerthingRequestRecomputeWindowsBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/recompute-windows (202).
 * @typedef {CustomsApprovalAccepted} BerthingRequestRecomputeWindowsResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/reopen-window.
 * @typedef {BerthingRequestReason} BerthingRequestReopenWindowBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/reopen-window (202).
 * @typedef {CustomsApprovalAccepted} BerthingRequestReopenWindowResponse
 */

/**
 * Query of GET /berthing-requests/{berthingRequest}/containers.
 * @typedef {object} BerthingRequestContainersQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {'FULL' | 'EMPTY' | 'MISSING'} [full_empty]
 * @property {string} [q]
 */

/**
 * Answer of GET /berthing-requests/{berthingRequest}/containers (200).
 * @typedef {object} BerthingRequestContainersResponse
 * @property {Array<ManifestContainer>} data
 * @property {PageMeta} meta
 */

/**
 * Query of GET /berthing-requests/{berthingRequest}/recommendation.
 * @typedef {object} BerthingRequestRecommendationQuery
 * @property {number} [version_no]
 */

/**
 * Answer of GET /berthing-requests/{berthingRequest}/recommendation (200).
 * @typedef {Recommendation} BerthingRequestRecommendationResponse
 */

/**
 * Query of GET /operational-plans.
 * @typedef {object} OperationalPlansListQuery
 * @property {number} [page] Page number, from 1. A page past the end returns 200 with empty data; out of range is 422.
 * @property {number} [per_page] Items per page. Out of range is 422 (never clamped).
 * @property {'CONFIRMED' | 'CANCELLED' | 'COMPLETED'} [status]
 * @property {number} [terminal_id]
 * @property {number} [vessel_id]
 * @property {string} [q]
 * @property {DateTime} [planned_from]
 * @property {DateTime} [planned_to]
 */

/**
 * Answer of GET /operational-plans (200).
 * @typedef {object} OperationalPlansListResponse
 * @property {Array<OperationalPlanSummary>} data
 * @property {PageMeta} meta
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/recommendation/confirm.
 * @typedef {ConfirmPlanRequest} BerthingRequestRecommendationConfirmBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/recommendation/confirm (200).
 * @typedef {OperationalPlan} BerthingRequestRecommendationConfirmResponse
 */

/**
 * Body of POST /berthing-requests/{berthingRequest}/recommendation/regenerate.
 * @typedef {RegenerateRecommendationRequest} BerthingRequestRecommendationRegenerateBody
 */

/**
 * Answer of POST /berthing-requests/{berthingRequest}/recommendation/regenerate (202).
 * @typedef {RecommendationRegenerationAccepted} BerthingRequestRecommendationRegenerateResponse
 */

/**
 * Body of POST /entry-window-proposals/{entryWindowProposal}/confirm.
 * @typedef {ConfirmEntryWindowRequest} EntryWindowProposalsConfirmBody
 */

/**
 * Answer of POST /entry-window-proposals/{entryWindowProposal}/confirm (200).
 * @typedef {BerthingRequest} EntryWindowProposalsConfirmResponse
 */

/**
 * Body of POST /baplie-files/{baplieFile}/withdraw.
 * @typedef {WithdrawBaplieFileRequest} BaplieFilesWithdrawBody
 */

/**
 * Answer of POST /baplie-files/{baplieFile}/withdraw (200).
 * @typedef {BaplieFile} BaplieFilesWithdrawResponse
 */

export const OPERATIONS = Object.freeze({
  authLogin: { method: 'POST', path: '/auth/login' },
  authMobileLogin: { method: 'POST', path: '/auth/mobile/login' },
  authMe: { method: 'GET', path: '/auth/me' },
  authChangePassword: { method: 'POST', path: '/auth/change-password' },
  authLogout: { method: 'POST', path: '/auth/logout' },
  auditLogsList: { method: 'GET', path: '/audit-logs' },
  eventsStream: { method: 'GET', path: '/events' },
  authorizeMobileChannel: { method: 'POST', path: '/broadcasting/auth' },
  syncChanges: { method: 'GET', path: '/sync/changes' },
  sendSyncEvents: { method: 'POST', path: '/sync/events' },
  listSyncEvents: { method: 'GET', path: '/sync/events' },
  usersList: { method: 'GET', path: '/users' },
  usersCreate: { method: 'POST', path: '/users' },
  usersShow: { method: 'GET', path: '/users/{user}' },
  usersDeactivate: { method: 'POST', path: '/users/{user}/deactivate' },
  usersActivate: { method: 'POST', path: '/users/{user}/activate' },
  usersAssignRole: { method: 'POST', path: '/users/{user}/roles' },
  usersEndRole: { method: 'POST', path: '/users/{user}/roles/end' },
  userDevicesList: { method: 'GET', path: '/users/{user}/devices' },
  userDevicesRevokeAll: { method: 'POST', path: '/users/{user}/devices/revoke-all' },
  userDevicesRevoke: { method: 'POST', path: '/users/{user}/devices/{device}/revoke' },
  userDevicesRestore: { method: 'POST', path: '/users/{user}/devices/{device}/restore' },
  terminalsList: { method: 'GET', path: '/terminals' },
  terminalsCreate: { method: 'POST', path: '/terminals' },
  terminalsShow: { method: 'GET', path: '/terminals/{terminal}' },
  terminalsUpdate: { method: 'PUT', path: '/terminals/{terminal}' },
  terminalsDeactivate: { method: 'POST', path: '/terminals/{terminal}/deactivate' },
  terminalsActivate: { method: 'POST', path: '/terminals/{terminal}/activate' },
  berthsList: { method: 'GET', path: '/berths' },
  berthsCreate: { method: 'POST', path: '/berths' },
  berthsShow: { method: 'GET', path: '/berths/{berth}' },
  berthsUpdate: { method: 'PUT', path: '/berths/{berth}' },
  berthsDeactivate: { method: 'POST', path: '/berths/{berth}/deactivate' },
  berthsActivate: { method: 'POST', path: '/berths/{berth}/activate' },
  berthsMaintenance: { method: 'POST', path: '/berths/{berth}/maintenance' },
  equipmentCategoriesList: { method: 'GET', path: '/equipment-categories' },
  capabilityTypesList: { method: 'GET', path: '/capability-types' },
  vesselTypesList: { method: 'GET', path: '/vessel-types' },
  cargoTypesList: { method: 'GET', path: '/cargo-types' },
  terminalOperationsTasksList: { method: 'GET', path: '/terminals/{terminal}/operations-tasks' },
  terminalSupervisorsList: { method: 'GET', path: '/terminals/{terminal}/supervisors' },
  terminalSupervisorAssignmentsCreate: {
    method: 'POST',
    path: '/terminals/{terminal}/supervisor-assignments',
  },
  terminalSupervisorSchedulesList: {
    method: 'GET',
    path: '/terminals/{terminal}/supervisor-schedules',
  },
  terminalSupervisorSchedulesCreate: {
    method: 'POST',
    path: '/terminals/{terminal}/supervisor-schedules',
  },
  terminalSupervisorSchedulesDelete: {
    method: 'DELETE',
    path: '/terminals/{terminal}/supervisor-schedules/{supervisorSchedule}',
  },
  terminalEquipmentList: { method: 'GET', path: '/terminals/{terminal}/equipment' },
  terminalEquipmentCreate: { method: 'POST', path: '/terminals/{terminal}/equipment' },
  terminalEquipmentShow: { method: 'GET', path: '/terminals/{terminal}/equipment/{equipment}' },
  terminalEquipmentUpdate: { method: 'PUT', path: '/terminals/{terminal}/equipment/{equipment}' },
  yardZoneTypesList: { method: 'GET', path: '/yard-zone-types' },
  imdgClassesList: { method: 'GET', path: '/imdg-classes' },
  terminalYardsList: { method: 'GET', path: '/terminals/{terminal}/yards' },
  terminalYardsCreate: { method: 'POST', path: '/terminals/{terminal}/yards' },
  terminalYardsShow: { method: 'GET', path: '/terminals/{terminal}/yards/{containerYard}' },
  terminalYardsUpdate: { method: 'PUT', path: '/terminals/{terminal}/yards/{containerYard}' },
  yardZonesList: { method: 'GET', path: '/terminals/{terminal}/yards/{containerYard}/zones' },
  yardZonesCreate: { method: 'POST', path: '/terminals/{terminal}/yards/{containerYard}/zones' },
  yardZonesShow: { method: 'GET', path: '/terminals/{terminal}/yard-zones/{yardZone}' },
  yardZonesUpdate: { method: 'PUT', path: '/terminals/{terminal}/yard-zones/{yardZone}' },
  yardZonesDelete: { method: 'DELETE', path: '/terminals/{terminal}/yard-zones/{yardZone}' },
  yardBlocksList: { method: 'GET', path: '/terminals/{terminal}/yard-zones/{yardZone}/blocks' },
  yardBlocksCreate: { method: 'POST', path: '/terminals/{terminal}/yard-zones/{yardZone}/blocks' },
  yardBlocksShow: { method: 'GET', path: '/terminals/{terminal}/yard-blocks/{yardBlock}' },
  yardBlocksUpdate: { method: 'PUT', path: '/terminals/{terminal}/yard-blocks/{yardBlock}' },
  yardBlocksDelete: { method: 'DELETE', path: '/terminals/{terminal}/yard-blocks/{yardBlock}' },
  yardBlocksLayout: { method: 'PUT', path: '/terminals/{terminal}/yard-blocks/{yardBlock}/layout' },
  yardSlotsList: { method: 'GET', path: '/terminals/{terminal}/yard-blocks/{yardBlock}/slots' },
  yardStackStatus: {
    method: 'POST',
    path: '/terminals/{terminal}/yard-blocks/{yardBlock}/stack-status',
  },
  yardSlotsUpdate: { method: 'PUT', path: '/terminals/{terminal}/yard-slots/{yardSlot}' },
  tugboatsList: { method: 'GET', path: '/tugboats' },
  tugboatsCreate: { method: 'POST', path: '/tugboats' },
  tugboatsShow: { method: 'GET', path: '/tugboats/{tugboat}' },
  tugboatsUpdate: { method: 'PATCH', path: '/tugboats/{tugboat}' },
  tugMastersList: { method: 'GET', path: '/tug-masters' },
  tugMastersCreate: { method: 'POST', path: '/tug-masters' },
  tugMastersShow: { method: 'GET', path: '/tug-masters/{tugMaster}' },
  tugMastersUpdate: { method: 'PATCH', path: '/tug-masters/{tugMaster}' },
  tugMastersAssignTugboat: { method: 'PUT', path: '/tug-masters/{tugMaster}/tugboat' },
  tugMastersDeactivate: { method: 'POST', path: '/tug-masters/{tugMaster}/deactivate' },
  tugMastersActivate: { method: 'POST', path: '/tug-masters/{tugMaster}/activate' },
  tugMasterSchedulesList: { method: 'GET', path: '/tug-master-schedules' },
  tugMasterSchedulesCreate: { method: 'POST', path: '/tug-master-schedules' },
  tugMasterSchedulesDelete: { method: 'DELETE', path: '/tug-master-schedules/{tugMasterSchedule}' },
  pilotsList: { method: 'GET', path: '/pilots' },
  pilotsCreate: { method: 'POST', path: '/pilots' },
  pilotsShow: { method: 'GET', path: '/pilots/{pilot}' },
  pilotsUpdate: { method: 'PATCH', path: '/pilots/{pilot}' },
  pilotsDeactivate: { method: 'POST', path: '/pilots/{pilot}/deactivate' },
  pilotsActivate: { method: 'POST', path: '/pilots/{pilot}/activate' },
  pilotSchedulesList: { method: 'GET', path: '/pilot-schedules' },
  pilotSchedulesCreate: { method: 'POST', path: '/pilot-schedules' },
  pilotSchedulesDelete: { method: 'DELETE', path: '/pilot-schedules/{pilotSchedule}' },
  pilotRankLimitsList: { method: 'GET', path: '/pilot-rank-limits' },
  pilotRankLimitsUpdate: { method: 'PATCH', path: '/pilot-rank-limits/{pilotRankLimit}' },
  portShiftsList: { method: 'GET', path: '/port-shifts' },
  portShiftsCreate: { method: 'POST', path: '/port-shifts' },
  portShiftsUpdate: { method: 'PATCH', path: '/port-shifts/{portShift}' },
  berthingRequestsList: { method: 'GET', path: '/berthing-requests' },
  berthingRequestsCreate: { method: 'POST', path: '/berthing-requests' },
  berthingRequestsShow: { method: 'GET', path: '/berthing-requests/{berthingRequest}' },
  berthingRequestsUpdate: { method: 'PUT', path: '/berthing-requests/{berthingRequest}' },
  berthingRequestsApprove: {
    method: 'POST',
    path: '/berthing-requests/{berthingRequest}/preliminary-approval',
  },
  berthingRequestsCustomsApproval: {
    method: 'POST',
    path: '/berthing-requests/{berthingRequest}/customs-approval',
  },
  berthingRequestsReturn: { method: 'POST', path: '/berthing-requests/{berthingRequest}/return' },
  berthingRequestsResubmit: {
    method: 'POST',
    path: '/berthing-requests/{berthingRequest}/resubmit',
  },
  berthingRequestsReject: { method: 'POST', path: '/berthing-requests/{berthingRequest}/reject' },
  berthingRequestsCancel: { method: 'POST', path: '/berthing-requests/{berthingRequest}/cancel' },
  berthingRequestsDeparture: {
    method: 'POST',
    path: '/berthing-requests/{berthingRequest}/departure',
  },
  baplieFilesList: { method: 'GET', path: '/baplie-files' },
  baplieFilesUpload: { method: 'POST', path: '/baplie-files' },
  systemInfo: { method: 'GET', path: '/system/info' },
  portProfileShow: { method: 'GET', path: '/port-profile' },
  portProfileUpdate: { method: 'PUT', path: '/port-profile/{portProfile}' },
  navigationChannelsList: { method: 'GET', path: '/navigation-channels' },
  navigationChannelsCreate: { method: 'POST', path: '/navigation-channels' },
  navigationChannelsUpdate: { method: 'PUT', path: '/navigation-channels/{channel}' },
  navigationChannelsDeactivate: {
    method: 'POST',
    path: '/navigation-channels/{channel}/deactivate',
  },
  navigationChannelsActivate: { method: 'POST', path: '/navigation-channels/{channel}/activate' },
  navigationChannelsReplaceWaypoints: {
    method: 'PUT',
    path: '/navigation-channels/{channel}/waypoints',
  },
  portSettingsList: { method: 'GET', path: '/port-settings' },
  portSettingsUpdate: { method: 'PUT', path: '/port-settings/{setting}' },
  productivityProfilesList: { method: 'GET', path: '/terminals/{terminal}/productivity-profiles' },
  productivityProfilesCreate: {
    method: 'POST',
    path: '/terminals/{terminal}/productivity-profiles',
  },
  productivityProfilesUpdate: {
    method: 'PUT',
    path: '/terminals/{terminal}/productivity-profiles/{terminalProductivityProfile}',
  },
  vesselsList: { method: 'GET', path: '/vessels' },
  vesselsShow: { method: 'GET', path: '/vessels/{vessel}' },
  vesselsUpdate: { method: 'PUT', path: '/vessels/{vessel}' },
  constraintTypesList: { method: 'GET', path: '/constraint-types' },
  safetyConstraintsList: { method: 'GET', path: '/safety-constraints' },
  safetyConstraintsCreate: { method: 'POST', path: '/safety-constraints' },
  safetyConstraintsShow: { method: 'GET', path: '/safety-constraints/{safetyConstraint}' },
  safetyConstraintsUpdate: { method: 'PUT', path: '/safety-constraints/{safetyConstraint}' },
  safetyConstraintsClose: { method: 'POST', path: '/safety-constraints/{safetyConstraint}/close' },
  tideConstituentSetsList: { method: 'GET', path: '/tide-constituent-sets' },
  tideConstituentSetsActivate: {
    method: 'POST',
    path: '/tide-constituent-sets/{tideConstituentSet}/activate',
  },
  baplieFilesShow: { method: 'GET', path: '/baplie-files/{baplieFile}' },
  baplieFilesIssues: { method: 'GET', path: '/baplie-files/{baplieFile}/issues' },
  berthingRequestPart1Result: {
    method: 'GET',
    path: '/berthing-requests/{berthingRequest}/part1-result',
  },
  entryWindowProposalsReject: {
    method: 'POST',
    path: '/entry-window-proposals/{entryWindowProposal}/reject',
  },
  berthingRequestRecomputeWindows: {
    method: 'POST',
    path: '/berthing-requests/{berthingRequest}/recompute-windows',
  },
  berthingRequestReopenWindow: {
    method: 'POST',
    path: '/berthing-requests/{berthingRequest}/reopen-window',
  },
  berthingRequestContainers: {
    method: 'GET',
    path: '/berthing-requests/{berthingRequest}/containers',
  },
  berthingRequestRecommendation: {
    method: 'GET',
    path: '/berthing-requests/{berthingRequest}/recommendation',
  },
  operationalPlansList: { method: 'GET', path: '/operational-plans' },
  berthingRequestRecommendationConfirm: {
    method: 'POST',
    path: '/berthing-requests/{berthingRequest}/recommendation/confirm',
  },
  berthingRequestRecommendationRegenerate: {
    method: 'POST',
    path: '/berthing-requests/{berthingRequest}/recommendation/regenerate',
  },
  entryWindowProposalsConfirm: {
    method: 'POST',
    path: '/entry-window-proposals/{entryWindowProposal}/confirm',
  },
  baplieFilesWithdraw: { method: 'POST', path: '/baplie-files/{baplieFile}/withdraw' },
})
