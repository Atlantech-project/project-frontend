// Berthing requests (FE-054 P-34, then P-35 and P-36). Rows come from GET /berthing-requests
// (port-api.yaml BerthingRequest): newest first, each with its vessel, terminal and submitter.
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
