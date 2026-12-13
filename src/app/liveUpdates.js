// The live update channel (FE-033, CT-05): one EventSource on GET /events while an office user
// is signed in. Each event marks the matching cached data stale, so the pages on screen fetch it
// again; pages that need the event itself (for example "entry windows ready" on P-36) listen with
// useLiveEvent.
import { onScopeDispose, ref, watch } from 'vue'
import { ROLES } from './roles'
import { EVENT_NAMES, RESYNC, keyUnderPaths, parseEventData, stalePaths } from '@/api/events'

// CT-05 §4: the office roles receive the stream. Field roles use the tablet, and the Marine
// Safety Officer has no `events.read`, so they are never connected (the server would answer 403).
export const LIVE_ROLES = Object.freeze([
  ROLES.PORT_GM,
  ROLES.PORT_STAFF,
  ROLES.PILOTAGE_MANAGER,
  ROLES.PILOTAGE_OFFICER,
  ROLES.TUG_MANAGER,
  ROLES.TUG_OFFICER,
  ROLES.TERMINAL_ADMIN,
  ROLES.TERMINAL_OFFICER,
])

// Events that arrive close together are applied once: a burst of 20 status changes reloads a
// list once, not 20 times.
export const BATCH_MS = 300
// After the server refuses or drops the stream for good (EventSource gives up on a non-200
// answer), try again after these waits, then every minute.
export const RETRY_MS = Object.freeze([3_000, 10_000, 30_000, 60_000])

// connecting · open · retrying (waiting to open a new stream) · off (signed out or no access)
export const liveState = ref('off')

const listeners = new Map()

// Call `handler(data)` for every `name` event. Returns the function that stops it.
export function onLiveEvent(name, handler) {
  if (!listeners.has(name)) listeners.set(name, new Set())
  listeners.get(name).add(handler)
  return () => listeners.get(name)?.delete(handler)
}

// The same, stopped with the component (or effect scope) that called it.
export function useLiveEvent(name, handler) {
  onScopeDispose(onLiveEvent(name, handler))
}

// Hands an event to the pages listening for it; exported for page tests.
export function notify(name, data) {
  for (const handler of listeners.get(name) ?? []) {
    try {
      handler(data)
    } catch (error) {
      console.error(`Live event ${name}:`, error)
    }
  }
}

// Opens and keeps the stream. `url` is read on each connect (from /config.json).
export function createLiveUpdates({
  queryClient,
  url,
  EventSourceImpl = globalThis.EventSource,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let source = null
  let retryTimer = null
  let batchTimer = null
  let attempts = 0
  let pending = new Set()
  let reloadAll = false
  // A stream opened after another one ended for good has no Last-Event-ID, so the events in
  // between are lost: reload what is on screen, as for RESYNC.
  let missedEvents = false

  function flush() {
    batchTimer = null
    if (reloadAll) queryClient.invalidateQueries()
    else if (pending.size) {
      const paths = [...pending]
      queryClient.invalidateQueries({ predicate: (query) => keyUnderPaths(query.queryKey, paths) })
    }
    pending = new Set()
    reloadAll = false
  }

  function schedule() {
    batchTimer ??= setTimer(flush, BATCH_MS)
  }

  function handle(name, raw) {
    const data = parseEventData(raw)
    if (name === RESYNC) reloadAll = true
    else for (const path of stalePaths(name, data)) pending.add(path)
    schedule()
    notify(name, data)
  }

  function connect() {
    if (!EventSourceImpl) return
    liveState.value = 'connecting'
    source = new EventSourceImpl(url(), { withCredentials: true })
    for (const name of EVENT_NAMES) {
      source.addEventListener(name, (event) => handle(name, event.data))
    }
    source.onopen = () => {
      attempts = 0
      liveState.value = 'open'
      if (missedEvents) {
        missedEvents = false
        reloadAll = true
        schedule()
      }
    }
    // The browser reconnects by itself (with Last-Event-ID) while readyState is CONNECTING.
    // CLOSED means it gave up: the server refused the stream or answered something else.
    source.onerror = () => {
      if (source?.readyState !== EventSourceImpl.CLOSED) {
        liveState.value = 'connecting'
        return
      }
      dropSource()
      missedEvents = true
      liveState.value = 'retrying'
      const wait = RETRY_MS[Math.min(attempts, RETRY_MS.length - 1)]
      attempts += 1
      retryTimer = setTimer(() => {
        retryTimer = null
        connect()
      }, wait)
    }
  }

  function dropSource() {
    if (!source) return
    source.onopen = null
    source.onerror = null
    source.close()
    source = null
  }

  return {
    start() {
      if (source || retryTimer) return
      attempts = 0
      missedEvents = false
      connect()
    },
    stop() {
      if (retryTimer) clearTimer(retryTimer)
      if (batchTimer) clearTimer(batchTimer)
      retryTimer = null
      batchTimer = null
      pending = new Set()
      reloadAll = false
      dropSource()
      liveState.value = 'off'
    },
  }
}

// Connect while an office user is signed in (and past the forced password change); disconnect
// on sign-out or a role without the stream.
export function installLiveUpdates({ session, ...options }) {
  const live = createLiveUpdates(options)
  watch(
    () => session.isSignedIn && !session.mustChangePassword && LIVE_ROLES.includes(session.role),
    (on) => (on ? live.start() : live.stop()),
    { immediate: true },
  )
  return live
}
