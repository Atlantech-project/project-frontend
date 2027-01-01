// Operational plans (FE-062 P-39). Rows come from GET /operational-plans (port-api.yaml
// OperationalPlanSummary): the last confirmed first, each with its request, vessel, terminal,
// berth and planned time at the berth. A terminal-scoped role gets only its terminal's plans.
import { createResource } from '@/api/resource'

export const plans = createResource('/operational-plans')

export const PAGE_SIZE = 25

export const PLAN_STATUSES = Object.freeze(['CONFIRMED', 'COMPLETED', 'CANCELLED'])
export const STATUS_FILTERS = Object.freeze(['', ...PLAN_STATUSES])

export const EMPTY_FILTERS = Object.freeze({ q: '', status: '', terminal: '', from: '', to: '' })

// The filter's days ("2027-01-02") as the start and the end of that day in UTC: the page shows
// times in UTC, and the API takes date-times.
const dayStart = (day) => `${day}T00:00:00Z`
const dayEnd = (day) => `${day}T23:59:59Z`

// The API refuses an end before the start (422), so the page says so before asking.
export function badRange({ from, to }) {
  return !!from && !!to && to < from
}

// Query for the API from the filter form. Empty filters are left out.
export function planParams({ q, status, terminal, from, to, page = 1 }) {
  const params = { page, per_page: PAGE_SIZE }
  const text = q?.trim()
  if (text) params.q = text
  if (status) params.status = status
  if (terminal) params.terminal_id = Number(terminal)
  if (!badRange({ from, to })) {
    if (from) params.planned_from = dayStart(from)
    if (to) params.planned_to = dayEnd(to)
  }
  return params
}

export function isFiltered(filters) {
  return Object.keys(EMPTY_FILTERS).some((key) => String(filters[key] ?? '').trim() !== '')
}
