import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive } from 'vue'
import { QueryClient } from '@tanstack/vue-query'
import { EVENT_MAP, keyUnderPaths, parseEventData, stalePaths } from '@/api/events'
import {
  BATCH_MS,
  LIVE_ROLES,
  RETRY_MS,
  createLiveUpdates,
  installLiveUpdates,
  liveState,
  onLiveEvent,
  useLiveEvent,
} from './liveUpdates'

// A stand-in for the browser's EventSource that the test drives by hand.
class FakeEventSource {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSED = 2
  static all = []
  constructor(url, options) {
    this.url = url
    this.options = options
    this.readyState = FakeEventSource.CONNECTING
    this.listeners = {}
    this.closed = false
    FakeEventSource.all.push(this)
  }
  addEventListener(name, fn) {
    ;(this.listeners[name] ??= []).push(fn)
  }
  close() {
    this.closed = true
    this.readyState = FakeEventSource.CLOSED
  }
  open() {
    this.readyState = FakeEventSource.OPEN
    this.onopen?.()
  }
  emit(name, data) {
    for (const fn of this.listeners[name] ?? []) fn({ data: JSON.stringify(data) })
  }
  fail({ closed }) {
    this.readyState = closed ? FakeEventSource.CLOSED : FakeEventSource.CONNECTING
    this.onerror?.()
  }
}

const latest = () => FakeEventSource.all.at(-1)

// The CT-05 v1.0 §5 event table, without RESYNC.
const CT05_EVENTS = [
  'REQUEST_STATUS_CHANGED',
  'BAPLIE_PARSED',
  'ENTRY_WINDOW_READY',
  'RECOMMENDATION_READY',
  'PLAN_CONFIRMED',
  'PLAN_CANCELLED',
  'ASSIGNMENT_CHANGED',
  'NOTIFICATION_CREATED',
  'NOTIFICATION_ACKNOWLEDGED',
  'DEVIATION_DETECTED',
  'REPLAN_PROPOSED',
  'YARD_RECOMMENDATION_READY',
  'YARD_RECOMMENDATION_FAILED',
  'DRIFT_ALERT',
  'RUN_FAILED',
]

let queryClient
let live

function setup() {
  queryClient = new QueryClient()
  vi.spyOn(queryClient, 'invalidateQueries')
  live = createLiveUpdates({
    queryClient,
    url: () => '/api/v1/events',
    EventSourceImpl: FakeEventSource,
  })
  return live
}

beforeEach(() => {
  vi.useFakeTimers()
  FakeEventSource.all = []
})

afterEach(() => {
  live?.stop()
  vi.useRealTimers()
})

describe('event map (CT-05)', () => {
  it('covers every CT-05 event', () => {
    expect(Object.keys(EVENT_MAP).sort()).toEqual([...CT05_EVENTS].sort())
  })

  it('names the paths an event makes stale', () => {
    expect(stalePaths('REQUEST_STATUS_CHANGED', {})).toEqual([
      '/berthing-requests',
      '/operational-plans',
    ])
    expect(stalePaths('RUN_FAILED', { run_type: 'PART1' })).toEqual(['/berthing-requests'])
    expect(stalePaths('RUN_FAILED', { run_type: 'BAPLIE' })).toContain('/baplie-files')
    expect(stalePaths('SOMETHING_NEW', {})).toEqual([])
  })

  it('matches cache keys by path and sub-path only', () => {
    const paths = ['/berthing-requests']
    expect(keyUnderPaths(['/berthing-requests', 'list', {}], paths)).toBe(true)
    expect(keyUnderPaths(['/berthing-requests/1550/containers', 'list', {}], paths)).toBe(true)
    expect(keyUnderPaths(['/berthing-requests-archive'], paths)).toBe(false)
    expect(keyUnderPaths(['/tugboats', 'list', {}], paths)).toBe(false)
    expect(keyUnderPaths([{ not: 'a path' }], paths)).toBe(false)
  })

  it('reads a broken data line as an empty object', () => {
    expect(parseEventData('{"id":1}')).toEqual({ id: 1 })
    expect(parseEventData('not json')).toEqual({})
    expect(parseEventData('null')).toEqual({})
  })
})

describe('live updates', () => {
  it('opens the stream with the session cookie', () => {
    setup().start()
    expect(latest().url).toBe('/api/v1/events')
    expect(latest().options).toEqual({ withCredentials: true })
    expect(liveState.value).toBe('connecting')
    latest().open()
    expect(liveState.value).toBe('open')
  })

  it('refreshes only the data the event is about', async () => {
    setup().start()
    latest().open()
    queryClient.setQueryData(['/berthing-requests', 'list', {}], { items: [] })
    queryClient.setQueryData(['/tugboats', 'list', {}], { items: [] })

    latest().emit('REQUEST_STATUS_CHANGED', { entity: 'berthing_request', id: 1550 })
    vi.advanceTimersByTime(BATCH_MS)

    expect(queryClient.getQueryState(['/berthing-requests', 'list', {}]).isInvalidated).toBe(true)
    expect(queryClient.getQueryState(['/tugboats', 'list', {}]).isInvalidated).toBe(false)
  })

  it('applies a burst of events once', () => {
    setup().start()
    latest().open()
    for (let id = 1; id <= 20; id += 1) latest().emit('REQUEST_STATUS_CHANGED', { id })
    vi.advanceTimersByTime(BATCH_MS)
    expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(1)
  })

  it('reloads everything on RESYNC', () => {
    setup().start()
    latest().open()
    latest().emit('RESYNC', { at: '2026-12-12T10:00:00Z' })
    vi.advanceTimersByTime(BATCH_MS)
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith()
  })

  it('ignores an event name it does not know', () => {
    setup().start()
    latest().open()
    latest().emit('SOMETHING_NEW', { id: 1 })
    vi.advanceTimersByTime(BATCH_MS)
    expect(queryClient.invalidateQueries).not.toHaveBeenCalled()
  })

  it('passes the event to pages that listen for it', () => {
    setup().start()
    latest().open()
    const seen = vi.fn()
    const stop = onLiveEvent('ENTRY_WINDOW_READY', seen)
    latest().emit('ENTRY_WINDOW_READY', { id: 1550, outcome: 'WINDOWS_FOUND' })
    stop()
    latest().emit('ENTRY_WINDOW_READY', { id: 1551 })
    expect(seen).toHaveBeenCalledTimes(1)
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ id: 1550 }))
  })

  it('stops a page listener with its scope', () => {
    setup().start()
    latest().open()
    const seen = vi.fn()
    const scope = effectScope()
    scope.run(() => useLiveEvent('BAPLIE_PARSED', seen))
    scope.stop()
    latest().emit('BAPLIE_PARSED', { id: 41 })
    expect(seen).not.toHaveBeenCalled()
  })

  it('lets the browser reconnect by itself while it is still trying', () => {
    setup().start()
    latest().open()
    latest().fail({ closed: false })
    expect(FakeEventSource.all).toHaveLength(1)
    expect(latest().closed).toBe(false)
    expect(liveState.value).toBe('connecting')
  })

  it('opens a new stream after the old one ended, and reloads what it missed', () => {
    setup().start()
    latest().open()
    latest().fail({ closed: true })
    expect(liveState.value).toBe('retrying')

    vi.advanceTimersByTime(RETRY_MS[0])
    expect(FakeEventSource.all).toHaveLength(2)
    latest().open()
    vi.advanceTimersByTime(BATCH_MS)
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith()
  })

  it('waits longer after each refusal', () => {
    setup().start()
    latest().fail({ closed: true })
    vi.advanceTimersByTime(RETRY_MS[0])
    latest().fail({ closed: true })
    vi.advanceTimersByTime(RETRY_MS[1] - 1)
    expect(FakeEventSource.all).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(FakeEventSource.all).toHaveLength(3)
  })

  it('closes the stream and drops pending work on stop', () => {
    setup().start()
    latest().open()
    latest().emit('REQUEST_STATUS_CHANGED', { id: 1 })
    live.stop()
    vi.advanceTimersByTime(BATCH_MS)
    expect(latest().closed).toBe(true)
    expect(queryClient.invalidateQueries).not.toHaveBeenCalled()
    expect(liveState.value).toBe('off')
  })
})

describe('installLiveUpdates', () => {
  function install(user) {
    const session = reactive({ isSignedIn: false, mustChangePassword: false, role: null, ...user })
    queryClient = new QueryClient()
    live = installLiveUpdates({
      session,
      queryClient,
      url: () => '/api/v1/events',
      EventSourceImpl: FakeEventSource,
    })
    return session
  }

  it('connects office roles only', () => {
    expect(LIVE_ROLES).not.toContain('MARINE_SAFETY_OFFICER')
    expect(LIVE_ROLES).not.toContain('MARINE_PILOT')
    install({ isSignedIn: true, role: 'MARINE_SAFETY_OFFICER' })
    expect(FakeEventSource.all).toHaveLength(0)
  })

  it('connects on sign-in and disconnects on sign-out', async () => {
    const session = install()
    expect(FakeEventSource.all).toHaveLength(0)

    Object.assign(session, { isSignedIn: true, role: 'PORT_STAFF' })
    await nextTick()
    expect(FakeEventSource.all).toHaveLength(1)

    Object.assign(session, { isSignedIn: false, role: null })
    await nextTick()
    expect(latest().closed).toBe(true)
  })

  it('waits for the forced password change', async () => {
    const session = install({ isSignedIn: true, role: 'TUG_OFFICER', mustChangePassword: true })
    expect(FakeEventSource.all).toHaveLength(0)
    session.mustChangePassword = false
    await nextTick()
    expect(FakeEventSource.all).toHaveLength(1)
  })
})
