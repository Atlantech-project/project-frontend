// Berthing requests (FE-054 P-34, then P-35 and P-36). Rows come from GET /berthing-requests
// (port-api.yaml BerthingRequest): newest first, each with its vessel, terminal and submitter.
import { http } from '@/api/http'
import { createResource } from '@/api/resource'
import { BERTHING_REQUEST_STATUSS } from '@/api/types.gen'

export const berthingRequests = createResource('/berthing-requests')

export const PAGE_SIZE = 25

// The lifecycle order, for the status filter ('' = all).
export const STATUSES = BERTHING_REQUEST_STATUSS
export const STATUS_FILTERS = Object.freeze(['', ...STATUSES])

export const EMPTY_FILTERS = Object.freeze({ q: '', status: '', terminal: '', from: '', to: '' })

// A date from the filter ("2026-12-12") as the start or the end of that day in UTC: the API
// takes date-times, and the page shows times in UTC.
const dayStart = (day) => `${day}T00:00:00Z`
const dayEnd = (day) => `${day}T23:59:59Z`

// The ETA range is backwards: the API refuses it (422), so the page says so before asking.
export function badEtaRange({ from, to }) {
  return !!from && !!to && to < from
}

// Query for the API from the filter form. Empty filters are left out.
export function requestParams({ q, status, terminal, from, to, page = 1 }) {
  const params = { page, per_page: PAGE_SIZE }
  const text = q?.trim()
  if (text) params.q = text
  if (status) params.status = status
  if (terminal) params.terminal_id = Number(terminal)
  if (!badEtaRange({ from, to })) {
    if (from) params.eta_from = dayStart(from)
    if (to) params.eta_to = dayEnd(to)
  }
  return params
}

export function isFiltered(filters) {
  return Object.keys(EMPTY_FILTERS).some((key) => String(filters[key] ?? '').trim() !== '')
}

// ---- P-36 decisions (FE-056) ----

// POST /berthing-requests/{id}/{action} with the version last read (and a reason when needed).
// All answer the request with its new version and status_history; customs approval answers 202
// with the queued Part 1 run as well.
export const REASON_ACTIONS = Object.freeze(['return', 'reject', 'cancel'])
// Asked once more in a dialog, without a reason: departure cannot be undone.
export const CONFIRM_ACTIONS = Object.freeze(['departure'])
export const REASON_MAX = 500

export async function decide(id, action, { version, reason } = {}) {
  const body = REASON_ACTIONS.includes(action) ? { version, reason } : { version }
  const { data } = await http.post(`/berthing-requests/${encodeURIComponent(id)}/${action}`, body)
  return data
}

// Which decisions a status allows (the API's transitions). Only Port Authority Staff decide;
// resubmitting is for the user who created the request.
export function actionsFor(request, user) {
  if (!request || user?.role !== 'PORT_STAFF') return []
  switch (request.status) {
    case 'SUBMITTED':
      return ['preliminary-approval', 'return', 'reject', 'cancel']
    case 'NEEDS_REVISION':
      return [...(request.submitted_by === user.id ? ['resubmit'] : []), 'cancel']
    case 'PRELIMINARY_APPROVED':
      return ['customs-approval']
    // The server refuses while a task of the plan is open (tasks_open, yard_open).
    case 'PLAN_CONFIRMED':
      return ['departure']
    default:
      return []
  }
}

// Editing (P-35) is open until preliminary approval.
export const EDITABLE_STATUSES = Object.freeze(['SUBMITTED', 'NEEDS_REVISION'])

// The newest timeline row that moved the request into `status` (who recorded it and when).
export function lastChangeTo(request, status) {
  return [...(request?.status_history ?? [])].reverse().find((row) => row.to_status === status)
}
