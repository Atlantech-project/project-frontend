// P-38 Recommendation Review (FE-059) and Confirm the plan (FE-061): the AI Part 2
// recommendation of a berthing request (port-api.yaml Recommendation, CT-20).
//
// Reading a version RECORDS A REVIEW by this user (FR-RC-12), and only a user who reviewed the
// current version may confirm it. So the page reads it only while it is open: never prefetch it,
// and never read it from another page.
import { http } from '@/api/http'

const enc = encodeURIComponent

export const NOTE_MAX = 500

export const recommendationPath = (requestId) => `/berthing-requests/${requestId}/recommendation`

// GET …/recommendation, or an older version with ?version_no=. 404: never solved.
export async function fetchRecommendation(requestId, versionNo = null) {
  const params = versionNo == null ? {} : { version_no: versionNo }
  const { data } = await http.get(recommendationPath(enc(requestId)), { params })
  return data
}

// POST …/recommendation/regenerate -> 202 {accepted}. `version` is the recommendation's, or null
// when there is none. The note is only kept for the record: it does not change the result.
export async function regenerate(requestId, version, note) {
  const body = { version: version ?? null }
  const text = note?.trim()
  if (text) body.context_note = text
  const { data } = await http.post(`${recommendationPath(enc(requestId))}/regenerate`, body)
  return data
}

// POST …/recommendation/confirm -> 200, the plan with its components.
export async function confirmPlan(requestId, version, optionId) {
  const { data } = await http.post(`${recommendationPath(enc(requestId))}/confirm`, {
    version,
    recommendation_option_id: optionId,
  })
  return data
}

// Regenerate is allowed in these request statuses.
export const REGENERATE_STATUSES = Object.freeze([
  'ENTRY_WINDOW_CONFIRMED',
  'RECOMMENDATION_GENERATED',
])

// P-36 offers the way to P-38 from these statuses.
export const RECOMMENDATION_STATUSES = Object.freeze([
  'ENTRY_WINDOW_CONFIRMED',
  'RECOMMENDATION_GENERATED',
  'PLAN_CONFIRMED',
  'COMPLETED',
])

export const isRunning = (rec) => ['QUEUED', 'RUNNING'].includes(rec?.run?.status)

// Did the LATEST solve fail to produce a new version, while an earlier one stays current?
export function latestRunNote(rec) {
  if (!rec?.run || isRunning(rec)) return null
  const outcome = rec.run.outcome
  if (!['NO_FEASIBLE_PLAN', 'GENERATION_FAILED', 'NOT_SOLVED'].includes(outcome)) return null
  return rec.options?.length ? 'kept' : null
}

// The page's main state: none (404) · calculating · no-plan · failed · options
export function recommendationState(rec, { missing = false } = {}) {
  if (missing || !rec) return 'none'
  if (rec.options?.length) return 'options'
  if (isRunning(rec)) return 'calculating'
  if (rec.run?.outcome === 'GENERATION_FAILED' || rec.run?.status === 'ERROR') return 'failed'
  return 'no-plan'
}

// May this user confirm an option of what is on screen? The current version only, pending
// review, while the request is RECOMMENDATION_GENERATED, and for Port Authority Staff.
export function canConfirm(request, rec, role, { viewingOlder = false } = {}) {
  return (
    role === 'PORT_STAFF' &&
    !viewingOlder &&
    request?.status === 'RECOMMENDATION_GENERATED' &&
    rec?.status === 'PENDING_REVIEW' &&
    (rec?.options?.length ?? 0) > 0
  )
}

export function canRegenerate(request, role) {
  return role === 'PORT_STAFF' && REGENERATE_STATUSES.includes(request?.status)
}

// An option needs a pilot to be confirmed (errors.recommendations.option_incomplete).
export const confirmable = (option) => !!option?.pilot

// Hours as "8 h" / "7.5 h".
export const hours = (value) => (value == null ? null : Number(Number(value).toFixed(1)))
