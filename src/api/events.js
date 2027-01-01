// Live update events (CT-05) and what each one refreshes (FE-033).
// An event only says that something changed; the pages fetch the details again over REST.
// Each event names the API paths whose cached data is now stale. A path covers its sub-paths,
// so '/berthing-requests' also refreshes '/berthing-requests/1550/containers'.

const REQUESTS = '/berthing-requests'

export const EVENT_MAP = Object.freeze({
  // A departure completes the plan too (P-39).
  REQUEST_STATUS_CHANGED: () => [REQUESTS, '/operational-plans'],
  BAPLIE_PARSED: () => ['/baplie-files', REQUESTS],
  ENTRY_WINDOW_READY: () => [REQUESTS, '/entry-window-proposals'],
  RECOMMENDATION_READY: () => [REQUESTS, '/recommendations'],
  PLAN_CONFIRMED: () => ['/operational-plans', REQUESTS],
  PLAN_CANCELLED: () => ['/operational-plans', REQUESTS],
  ASSIGNMENT_CHANGED: () => ['/operational-plans', '/plan-components'],
  NOTIFICATION_CREATED: () => ['/notifications'],
  NOTIFICATION_ACKNOWLEDGED: () => ['/notifications', '/plan-components'],
  DEVIATION_DETECTED: () => ['/deviations', '/plan-components'],
  REPLAN_PROPOSED: () => [REQUESTS, '/recommendations'],
  YARD_RECOMMENDATION_READY: () => ['/terminal-recommendations', REQUESTS],
  YARD_RECOMMENDATION_FAILED: () => ['/terminal-recommendations', REQUESTS],
  DRIFT_ALERT: () => ['/drift-measurements'],
  // A failed BAPLIE parse also changes the file's state on P-31.
  RUN_FAILED: (data) => (data?.run_type === 'BAPLIE' ? [REQUESTS, '/baplie-files'] : [REQUESTS]),
})

// RESYNC: the missed events can't be replayed, so everything on screen is reloaded.
export const RESYNC = 'RESYNC'

export const EVENT_NAMES = Object.freeze([...Object.keys(EVENT_MAP), RESYNC])

// The paths an event makes stale. Unknown events refresh nothing (CT-05 §5: ignore them).
export function stalePaths(name, data) {
  return EVENT_MAP[name]?.(data) ?? []
}

// Does a cache key belong to one of these paths? Keys start with the API path (resourceKeys).
export function keyUnderPaths(queryKey, paths) {
  const head = queryKey?.[0]
  if (typeof head !== 'string') return false
  return paths.some((path) => head === path || head.startsWith(`${path}/`))
}

// The `data` line is JSON; a broken one is treated as an event without details.
export function parseEventData(raw) {
  try {
    const data = JSON.parse(raw)
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}
