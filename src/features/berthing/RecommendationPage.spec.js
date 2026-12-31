import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { db, signInAs } from '@/mocks/handlers'
import { bodyButton, mountAt } from '@/features/users/testing'
import { notify } from '@/app/liveUpdates'
import { choose } from '@/mocks/select'
import { loadSpec, operations, schemaErrors } from '../../../scripts/api-contract.mjs'
import { http as api } from '@/api/http'
import { canConfirm, latestRunNote, recommendationState } from './recommendation'

afterEach(() => {
  document.body.innerHTML = ''
})

const stored = (id) => db.berthingRequests.find((r) => r.id === id)
const button = (wrapper, text) => wrapper.findAll('button').find((b) => b.text().includes(text))
const settle = async () => {
  await flushPromises()
  await flushPromises()
}

async function openRec(id = 1552, as = 'port.staff') {
  const { wrapper, router } = await mountAt(`/berthing/requests/${id}/recommendation`, { as })
  await settle()
  await settle()
  return { wrapper, router }
}

describe('recommendation rules', () => {
  const rec = (extra = {}) => ({
    run: { status: 'OPTIMAL', outcome: 'SOLVED' },
    status: 'PENDING_REVIEW',
    options: [{ id: 1 }],
    ...extra,
  })

  it('tells the states apart', () => {
    expect(recommendationState(null, { missing: true })).toBe('none')
    expect(recommendationState(rec())).toBe('options')
    expect(recommendationState(rec({ options: [], run: { status: 'QUEUED' } }))).toBe('calculating')
    expect(
      recommendationState(
        rec({ options: [], run: { status: 'INFEASIBLE', outcome: 'NO_FEASIBLE_PLAN' } }),
      ),
    ).toBe('no-plan')
    expect(
      recommendationState(
        rec({ options: [], run: { status: 'ERROR', outcome: 'GENERATION_FAILED' } }),
      ),
    ).toBe('failed')
  })

  it('says when a newer solve found nothing and the old version stays', () => {
    expect(latestRunNote(rec({ run: { status: 'INFEASIBLE', outcome: 'NO_FEASIBLE_PLAN' } }))).toBe(
      'kept',
    )
    expect(latestRunNote(rec())).toBeNull()
  })

  it('lets only staff confirm the current version of a generated recommendation', () => {
    const request = { status: 'RECOMMENDATION_GENERATED' }
    expect(canConfirm(request, rec(), 'PORT_STAFF')).toBe(true)
    expect(canConfirm(request, rec(), 'PORT_STAFF', { viewingOlder: true })).toBe(false)
    expect(canConfirm(request, rec({ status: 'CONFIRMED' }), 'PORT_STAFF')).toBe(false)
    expect(canConfirm({ status: 'PLAN_CONFIRMED' }, rec(), 'PORT_STAFF')).toBe(false)
    expect(canConfirm(request, rec(), 'PORT_GM')).toBe(false)
  })

  it('the mock answers in the shape of the contract', async () => {
    const spec = loadSpec()
    const op = operations(spec).find((o) => o.id === 'berthingRequestRecommendation')
    signInAs('port.staff')
    const { data } = await api.get('/berthing-requests/1552/recommendation')
    expect(schemaErrors(spec, op.response, data)).toEqual([])
  })
})

describe('P-38 Recommendation Review', () => {
  beforeEach(() => {
    Object.assign(stored(1552), { status: 'RECOMMENDATION_GENERATED' })
    Object.assign(db.part1Results[1552].proposal, { status: 'CONFIRMED', confirmed_window_id: 38 })
  })

  it('shows the ranked options with names, times, rationale and factors', async () => {
    const { wrapper } = await openRec()
    const text = wrapper.text()
    expect(text).toContain('Coastal Horizon')
    expect(text).toContain('Confirmed entry window: 13 Dec 2026')
    expect(text).toContain('Version 2 · AI · Pending review')
    expect(wrapper.findAll('[data-test="options"] > li')).toHaveLength(2)
    expect(text).toContain('A-01')
    expect(text).toContain('Damietta 1 + Damietta 2')
    expect(text).toContain('Mahmoud Farid')
    expect(text).toContain('8 h / 10.5 h')
    expect(text).toContain('Earliest berth in the entry window')
    expect(text).toContain('Resource cost · 100')
    expect(text).toContain('No pilot · cannot be confirmed')
    expect(text).toContain('Not assessed')
    expect(text).toContain('No explanation was given.')
    // Reading it recorded a review.
    expect(db.reviewed).toContain('2:42')
  })

  it('confirms the chosen option as the plan', async () => {
    const { wrapper } = await openRec()
    const radios = wrapper.findAll('input[type="radio"]')
    expect(radios[1].attributes('disabled')).toBeDefined()
    await button(wrapper, 'Confirm plan').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Confirm the plan for request 1552?')
    expect(document.body.textContent).toContain('cannot be cancelled from the system yet')
    bodyButton('Confirm plan', { last: true }).click()
    await settle()
    await settle()
    expect(stored(1552).status).toBe('PLAN_CONFIRMED')
    expect(wrapper.find('[data-test="plan-confirmed"]').text()).toContain('Berth ·')
    expect(wrapper.text()).toContain('Plan confirmed')
    expect(button(wrapper, 'Confirm plan')).toBeUndefined()
    expect(button(wrapper, 'Ask for a new recommendation')).toBeUndefined()
  })

  it('names the berth, tug or pilot taken meanwhile', async () => {
    db.recommendations[1552].takenResources = [
      { type: 'TUG', id: 2 },
      { type: 'BERTH', id: 1 },
    ]
    const { wrapper } = await openRec()
    await button(wrapper, 'Confirm plan').trigger('click')
    await flushPromises()
    bodyButton('Confirm plan', { last: true }).click()
    await settle()
    const taken = wrapper.find('[data-test="taken"]').text()
    expect(taken).toContain('Tug Damietta 2')
    expect(taken).toContain('Berth A-01')
    expect(wrapper.text()).toContain('Nothing was saved')
    expect(stored(1552).status).toBe('RECOMMENDATION_GENERATED')
  })

  it('asks for a new recommendation and waits for it on the live stream', async () => {
    const { wrapper } = await openRec()
    await button(wrapper, 'Ask for a new recommendation').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('It does not change the result.')
    const box = document.body.querySelector('#rec-note')
    box.value = 'Berth 3 is free again'
    box.dispatchEvent(new Event('input'))
    bodyButton('Ask for a new recommendation', { last: true }).click()
    await settle()
    expect(db.regenerations).toContain(1552)
    expect(wrapper.find('[data-test="calculating"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('The current one stays on screen')
    expect(button(wrapper, 'Confirm plan')).toBeUndefined()
    // A null error_category: no plan found, not a failure. The old version stays.
    notify('RUN_FAILED', { id: 1552, run_type: 'PART2', error_category: null })
    await settle()
    expect(wrapper.text()).toContain('The new calculation found no plan')
    expect(wrapper.text()).not.toContain('technical failure')
    expect(button(wrapper, 'Confirm plan')).toBeTruthy()
  })

  it('reports a technical failure of the new calculation', async () => {
    const { wrapper } = await openRec()
    await button(wrapper, 'Ask for a new recommendation').trigger('click')
    await flushPromises()
    bodyButton('Ask for a new recommendation', { last: true }).click()
    await settle()
    notify('RUN_FAILED', { id: 1552, run_type: 'PART1', error_category: 'TIMEOUT' })
    await settle()
    expect(wrapper.find('[data-test="calculating"]').exists()).toBe(true)
    notify('RUN_FAILED', { id: 1552, run_type: 'PART2', error_category: 'SOLVER_ERROR' })
    await settle()
    expect(wrapper.text()).toContain('The new calculation failed')
  })

  it('shows the new version when it is ready', async () => {
    const { wrapper } = await openRec()
    await button(wrapper, 'Ask for a new recommendation').trigger('click')
    await flushPromises()
    bodyButton('Ask for a new recommendation', { last: true }).click()
    await settle()
    const rec = db.recommendations[1552]
    rec.version_no = 3
    rec.recommendation_id = 43
    rec.version = 'rec43-1'
    rec.versions.unshift({ ...rec.versions[0], recommendation_id: 43, version_no: 3 })
    rec.versions[1].status = 'REPLACED'
    notify('RECOMMENDATION_READY', { id: 1552, recommendation_id: 43 })
    await settle()
    await settle()
    expect(wrapper.find('[data-test="calculating"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Version 3 · AI')
  })

  it('shows the reasons when no plan was found', async () => {
    Object.assign(db.recommendations[1552], {
      run: { id: 11, status: 'INFEASIBLE', outcome: 'NO_FEASIBLE_PLAN', reason_code: null },
      recommendation_id: null,
      version: null,
      version_no: null,
      status: null,
      source: null,
      purpose: null,
      options: [],
      versions: [],
      binding_constraints: [
        {
          kind: 'STRUCTURAL',
          detail: 'No berth accepts LOA 366 m',
          constraint_type_code: 'MAX_LOA',
        },
      ],
    })
    const { wrapper } = await openRec()
    const box = wrapper.find('[data-test="no-plan"]').text()
    expect(box).toContain('No feasible plan')
    expect(box).toContain('Maximum length')
    expect(box).toContain('No berth accepts LOA 366 m')
    expect(button(wrapper, 'Confirm plan')).toBeUndefined()
    expect(button(wrapper, 'Ask for a new recommendation')).toBeTruthy()
  })

  it('opens an older version read-only', async () => {
    const { wrapper } = await openRec()
    await choose(wrapper, 'rec-version', '1')
    await settle()
    expect(wrapper.text()).toContain('Older versions are read-only.')
    expect(wrapper.find('[data-test="version-line"]').text()).toContain('Version 1')
    expect(button(wrapper, 'Confirm plan')).toBeUndefined()
  })

  it('waits for the first recommendation after the window was confirmed', async () => {
    Object.assign(stored(1552), { status: 'ENTRY_WINDOW_CONFIRMED' })
    delete db.recommendations[1552]
    const { wrapper } = await openRec()
    expect(wrapper.find('[data-test="calculating"]').exists()).toBe(true)
  })

  it('opens from the request details', async () => {
    const { wrapper, router } = await mountAt('/berthing/requests/1552', { as: 'port.staff' })
    await settle()
    expect(db.reviewed).toEqual([])
    const link = wrapper.findAll('a').find((a) => a.text().includes('Review recommendation'))
    await link.trigger('click')
    await settle()
    expect(router.currentRoute.value.name).toBe('berthing-recommendation')
  })
})
