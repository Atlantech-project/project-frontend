// P-37 Entry-Time Window Review (FE-057): the latest AI Part 1 result of a berthing request and
// the staff decision on it (port-api.yaml Part1Result, CT-20). Each write sends the version it
// last read, and each object has its own: confirm and reject send the PROPOSAL's version,
// recompute and reopen send the REQUEST's version.
import { http } from '@/api/http'

const enc = encodeURIComponent

export const REASON_MAX = 500

// GET /berthing-requests/{id}/part1-result. A 404 means no calculation has run yet.
export async function fetchPart1Result(requestId) {
  const { data } = await http.get(`/berthing-requests/${enc(requestId)}/part1-result`)
  return data
}

// POST /entry-window-proposals/{id}/confirm -> the request, now ENTRY_WINDOW_CONFIRMED.
export async function confirmWindow(proposal, windowId) {
  const { data } = await http.post(`/entry-window-proposals/${enc(proposal.id)}/confirm`, {
    window_id: windowId,
    version: proposal.version,
  })
  return data
}

// POST /entry-window-proposals/{id}/reject -> the Part 1 result with the proposal REJECTED.
export async function rejectWindows(proposal, reason) {
  const { data } = await http.post(`/entry-window-proposals/${enc(proposal.id)}/reject`, {
    reason,
    version: proposal.version,
  })
  return data
}

// POST /berthing-requests/{id}/recompute-windows | reopen-window -> 202, the request with the
// queued Part 1 run (part1_run). The result arrives later as ENTRY_WINDOW_READY or RUN_FAILED.
export async function recomputeWindows(request) {
  const { data } = await http.post(`/berthing-requests/${enc(request.id)}/recompute-windows`, {
    version: request.version,
  })
  return data
}

export async function reopenWindow(request, reason) {
  const { data } = await http.post(`/berthing-requests/${enc(request.id)}/reopen-window`, {
    reason,
    version: request.version,
  })
  return data
}

// What the page shows for a result (the backend hand-off's table):
// none (404) · calculating · failed · windows · no-window · no-data
export function resultState(result, { missing = false } = {}) {
  if (missing || !result) return 'none'
  const { status, outcome } = result.run ?? {}
  if (status === 'QUEUED' || status === 'RUNNING') return 'calculating'
  if (status === 'FAILED' || status === 'REPLACED') return 'failed'
  if (outcome === 'WINDOWS_FOUND') return 'windows'
  if (outcome === 'NO_FEASIBLE_WINDOW') return 'no-window'
  if (outcome === 'ENV_DATA_UNAVAILABLE') return 'no-data'
  return 'failed'
}

// The decisions Port Authority Staff may take, from the request status and the proposal.
export function entryWindowActions(request, result, role) {
  if (role !== 'PORT_STAFF' || !request) return []
  const proposal = result?.proposal
  const open = request.status === 'CUSTOMS_APPROVED' && proposal?.status === 'PROPOSED'
  const actions = []
  if (open && result.windows?.length) actions.push('confirm')
  if (open) actions.push('reject')
  if (request.status === 'CUSTOMS_APPROVED') actions.push('recompute')
  if (['ENTRY_WINDOW_CONFIRMED', 'RECOMMENDATION_GENERATED'].includes(request.status))
    actions.push('reopen')
  return actions
}

// Request statuses from which P-36 offers the way to P-37.
export const REVIEW_STATUSES = Object.freeze([
  'CUSTOMS_APPROVED',
  'ENTRY_WINDOW_CONFIRMED',
  'RECOMMENDATION_GENERATED',
  'PLAN_CONFIRMED',
])

// The safe windows and the blocked periods on one time line, oldest first (the strip of
// "Proposed intervals" in Figma). Each piece: { kind: 'safe' | 'blocked', start, end, ... }.
export function timeline(result) {
  const safe = (result?.windows ?? []).map((w) => ({
    kind: 'safe',
    id: w.id,
    start: w.window_start,
    end: w.window_end,
  }))
  const blocked = (result?.blocked_periods ?? []).map((p, index) => ({
    kind: 'blocked',
    id: `b${index}`,
    start: p.period_start,
    end: p.period_end,
    code: p.limiting_constraint?.code ?? null,
  }))
  return [...safe, ...blocked].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}

// Age of a data source in whole hours (0 for less than an hour), from `now`.
export function ageHours(iso, now = Date.now()) {
  const at = Date.parse(iso)
  if (Number.isNaN(at)) return null
  return Math.max(0, Math.floor((now - at) / 3_600_000))
}

// Confidence 0..1 as a whole percent, or null.
export const percent = (value) => (value == null ? null : Math.round(Number(value) * 100))
