import { describe, it, expect, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { http } from 'msw'
import { db, problem, signInAs } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { bodyButton, mountAt } from '@/features/users/testing'
import { notify } from '@/app/liveUpdates'
import { loadSpec, operations, schemaErrors } from '../../../scripts/api-contract.mjs'
import { http as api } from '@/api/http'
import { ageHours, entryWindowActions, resultState, timeline } from './entryWindow'

const API = '/api/v1'

afterEach(() => {
  document.body.innerHTML = ''
})

async function openWindows(id = 1552, as = 'port.staff') {
  const { wrapper, router } = await mountAt(`/berthing/requests/${id}/entry-window`, { as })
  await flushPromises()
  await flushPromises()
  return { wrapper, router }
}

const button = (wrapper, text) => wrapper.findAll('button').find((b) => b.text().includes(text))
const stored = (id) => db.berthingRequests.find((r) => r.id === id)
const settle = async () => {
  await flushPromises()
  await flushPromises()
}

async function giveReason(text, confirm) {
  const box = document.body.querySelector('#entry-window-reason-text')
  box.value = text
  box.dispatchEvent(new Event('input'))
  await flushPromises()
  bodyButton(confirm, { last: true }).click()
  await settle()
}

describe('entry-window rules', () => {
  const result = (status, outcome, proposal = 'PROPOSED', windows = [{ id: 1 }]) => ({
    run: { status, outcome },
    proposal: proposal && { status: proposal },
    windows,
  })

  it('tells the result states apart', () => {
    expect(resultState(null, { missing: true })).toBe('none')
    expect(resultState(result('QUEUED', null))).toBe('calculating')
    expect(resultState(result('RUNNING', null))).toBe('calculating')
    expect(resultState(result('FAILED', null))).toBe('failed')
    expect(resultState(result('DONE', 'WINDOWS_FOUND'))).toBe('windows')
    expect(resultState(result('DONE', 'NO_FEASIBLE_WINDOW'))).toBe('no-window')
    expect(resultState(result('DONE', 'ENV_DATA_UNAVAILABLE'))).toBe('no-data')
  })

  it('offers each decision only in its status, to Port Authority Staff', () => {
    const open = result('DONE', 'WINDOWS_FOUND')
    const staff = 'PORT_STAFF'
    expect(entryWindowActions({ status: 'CUSTOMS_APPROVED' }, open, staff)).toEqual([
      'confirm',
      'reject',
      'recompute',
    ])
    const none = result('DONE', 'NO_FEASIBLE_WINDOW', 'PROPOSED', [])
    expect(entryWindowActions({ status: 'CUSTOMS_APPROVED' }, none, staff)).toEqual([
      'reject',
      'recompute',
    ])
    expect(entryWindowActions({ status: 'CUSTOMS_APPROVED' }, null, staff)).toEqual(['recompute'])
    const done = result('DONE', 'WINDOWS_FOUND', 'CONFIRMED')
    expect(entryWindowActions({ status: 'ENTRY_WINDOW_CONFIRMED' }, done, staff)).toEqual([
      'reopen',
    ])
    expect(entryWindowActions({ status: 'RECOMMENDATION_GENERATED' }, done, staff)).toEqual([
      'reopen',
    ])
    expect(entryWindowActions({ status: 'PLAN_CONFIRMED' }, done, staff)).toEqual([])
    expect(entryWindowActions({ status: 'CUSTOMS_APPROVED' }, open, 'PORT_GM')).toEqual([])
  })

  it('puts safe windows and blocked periods on one time line', () => {
    const line = timeline(db.part1Results[1552])
    expect(line.map((p) => p.kind)).toEqual(['safe', 'blocked', 'safe'])
    expect(line[1].code).toBe('MAX_WIND_KN')
  })

  it('counts the age of data in whole hours', () => {
    const now = Date.parse('2026-12-12T13:30:00Z')
    expect(ageHours('2026-12-12T10:00:00Z', now)).toBe(3)
    expect(ageHours('2026-12-12T13:10:00Z', now)).toBe(0)
    expect(ageHours('nope', now)).toBeNull()
  })

  it('the mock answers in the shape of the contract', async () => {
    const spec = loadSpec()
    const op = operations(spec).find((o) => o.id === 'berthingRequestPart1Result')
    signInAs('port.staff')
    const { data } = await api.get('/berthing-requests/1552/part1-result')
    expect(schemaErrors(spec, op.response, data)).toEqual([])
  })
})

describe('P-37 Entry-Time Window Review', () => {
  it('shows the request, the data sources, the time line and the windows', async () => {
    const { wrapper } = await openWindows()
    const text = wrapper.text()
    expect(text).toContain('Coastal Horizon')
    expect(text).toContain('Request 1552')
    expect(text).toContain('Weather forecast')
    expect(text).toContain('Open-Meteo · Secondary source')
    expect(text).toContain('Stale')
    expect(text).toContain('Some data behind this result is old')
    expect(wrapper.findAll('[data-test="strip"] li')).toHaveLength(3)
    expect(text).toContain('Maximum wind')
    expect(text).toContain('Peak congestion in these windows: 41%')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(text).toContain('87%')
    expect(text).toContain('Selected safe window: 13 Dec 2026 · \u206604:00–09:00\u2069 UTC')
  })

  it('confirms the chosen window after a confirmation step', async () => {
    const { wrapper } = await openWindows()
    const second = wrapper.findAll('input[type="radio"]')[1]
    await second.setValue(true)
    expect(wrapper.text()).toContain('13:00–16:00')
    await button(wrapper, 'Confirm window').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Confirm this entry window?')
    bodyButton('Confirm window', { last: true }).click()
    await settle()
    expect(stored(1552).status).toBe('ENTRY_WINDOW_CONFIRMED')
    expect(db.part1Results[1552].proposal.confirmed_window_id).toBe(37)
    expect(wrapper.text()).toContain('Entry window confirmed')
    expect(button(wrapper, 'Confirm window')).toBeUndefined()
    expect(button(wrapper, 'Reopen entry window')).toBeTruthy()
  })

  it('rejects all windows with a reason', async () => {
    const { wrapper } = await openWindows()
    await button(wrapper, 'Reject all').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Reject all windows for request 1552?')
    await giveReason('  ', 'Reject all')
    expect(document.body.textContent).toContain('Write a reason.')
    await giveReason('The agent asked for another day', 'Reject all')
    expect(db.part1Results[1552].proposal.status).toBe('REJECTED')
    expect(wrapper.text()).toContain('All windows rejected')
    expect(button(wrapper, 'Confirm window')).toBeUndefined()
    expect(button(wrapper, 'Recompute')).toBeTruthy()
  })

  it('recomputes and waits for the result on the live stream', async () => {
    const { wrapper } = await openWindows()
    await button(wrapper, 'Recompute').trigger('click')
    await settle()
    expect(wrapper.text()).toContain('Calculating entry windows')
    expect(button(wrapper, 'Confirm window')).toBeUndefined()
    db.part1Results[1552] = {
      ...db.part1Results[1552],
      run: { id: 99, status: 'DONE', outcome: 'NO_FEASIBLE_WINDOW', finished_at: null },
      proposal: {
        id: 57,
        version: 'ewp57-1',
        status: 'PROPOSED',
        peak_congestion_score: null,
        confirmed_window_id: null,
      },
      windows: [],
    }
    notify('ENTRY_WINDOW_READY', { id: 4242, outcome: 'NO_FEASIBLE_WINDOW' })
    await settle()
    expect(wrapper.text()).toContain('Calculating entry windows')
    notify('ENTRY_WINDOW_READY', { id: 1552, outcome: 'NO_FEASIBLE_WINDOW' })
    await settle()
    expect(wrapper.text()).toContain('No safe entry window')
    expect(wrapper.findAll('tbody tr')).toHaveLength(0)
    expect(button(wrapper, 'Reject all')).toBeTruthy()
  })

  it('offers Recompute when the forecast behind the window is outdated', async () => {
    db.part1Results[1552].forecastOutdated = true
    const { wrapper } = await openWindows()
    await button(wrapper, 'Confirm window').trigger('click')
    await flushPromises()
    bodyButton('Confirm window', { last: true }).click()
    await settle()
    expect(wrapper.text()).toContain('no longer the latest usable forecast')
    expect(wrapper.find('[role="alert"]').findAll('button').at(0).text()).toBe('Recompute')
    expect(stored(1552).status).toBe('CUSTOMS_APPROVED')
  })

  it('explains missing weather data without calling it unsafe', async () => {
    db.part1Results[1552] = {
      run: { id: 84, status: 'DONE', outcome: 'ENV_DATA_UNAVAILABLE', finished_at: null },
      proposal: null,
      windows: [],
      blocked_periods: [],
      data_sources: [],
    }
    const { wrapper } = await openWindows()
    expect(wrapper.text()).toContain('Weather or tide data is missing')
    expect(wrapper.text()).toContain('This does not mean the weather is unsafe')
    expect(button(wrapper, 'Reject all')).toBeUndefined()
    expect(button(wrapper, 'Recompute')).toBeTruthy()
  })

  it('offers Recompute when nothing was calculated yet', async () => {
    delete db.part1Results[1552]
    const { wrapper } = await openWindows()
    expect(wrapper.text()).toContain('No calculation yet')
    await button(wrapper, 'Recompute').trigger('click')
    await settle()
    expect(wrapper.text()).toContain('Calculating entry windows')
    notify('RUN_FAILED', { id: 1552, run_type: 'PART2', error_category: null })
    await settle()
    expect(wrapper.text()).toContain('Calculating entry windows')
    db.part1Results[1552].run.status = 'FAILED'
    notify('RUN_FAILED', { id: 1552, run_type: 'PART1', error_category: 'TIMEOUT' })
    await settle()
    expect(wrapper.text()).toContain('The calculation failed')
  })

  it('reopens a confirmed window with a reason', async () => {
    Object.assign(stored(1552), { status: 'ENTRY_WINDOW_CONFIRMED' })
    Object.assign(db.part1Results[1552].proposal, { status: 'CONFIRMED', confirmed_window_id: 38 })
    const { wrapper } = await openWindows()
    expect(wrapper.text()).toContain('Entry window confirmed')
    expect(wrapper.text()).toContain('Confirmed')
    await button(wrapper, 'Reopen entry window').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('cancels the confirmed window')
    await giveReason('The vessel is delayed', 'Reopen entry window')
    expect(stored(1552).status).toBe('CUSTOMS_APPROVED')
    expect(stored(1552).status_history.at(-1).note).toBe('The vessel is delayed')
    expect(wrapper.text()).toContain('Calculating entry windows')
  })

  it('shows the API message when a solve is still running', async () => {
    Object.assign(stored(1552), { status: 'RECOMMENDATION_GENERATED' })
    server.use(
      http.post(`${API}/berthing-requests/:id/reopen-window`, () =>
        problem(409, 'CONFLICT', { message_key: 'errors.entry_windows.solve_running' }),
      ),
    )
    const { wrapper } = await openWindows()
    await button(wrapper, 'Reopen entry window').trigger('click')
    await flushPromises()
    await giveReason('Delay', 'Reopen entry window')
    expect(wrapper.text()).toContain('A recommendation is being calculated')
  })

  it('offers a reload when someone else changed the proposal', async () => {
    const { wrapper } = await openWindows()
    db.part1Results[1552].proposal.version = 'ewp56-9'
    await button(wrapper, 'Confirm window').trigger('click')
    await flushPromises()
    bodyButton('Confirm window', { last: true }).click()
    await settle()
    expect(document.body.textContent).toContain('changed by someone else')
    expect(stored(1552).status).toBe('CUSTOMS_APPROVED')
  })

  it('shows a missing request', async () => {
    const { wrapper } = await openWindows(4242)
    expect(wrapper.text()).toContain('Request not found')
  })

  it('opens from the request details', async () => {
    const { wrapper, router } = await mountAt('/berthing/requests/1552', { as: 'port.staff' })
    await settle()
    const link = wrapper.findAll('a').find((a) => a.text().includes('Review entry windows'))
    await link.trigger('click')
    await settle()
    expect(router.currentRoute.value.name).toBe('berthing-entry-window')
  })
})
