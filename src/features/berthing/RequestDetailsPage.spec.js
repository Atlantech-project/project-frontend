import { describe, it, expect, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { http } from 'msw'
import { db, problem } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { bodyButton, mountAt } from '@/features/users/testing'
import { notify } from '@/app/liveUpdates'
import { actionsFor, lastChangeTo } from './requests'

const API = '/api/v1'

afterEach(() => {
  document.body.innerHTML = ''
})

async function openRequest(id, as = 'port.staff') {
  const { wrapper, router } = await mountAt(`/berthing/requests/${id}`, { as })
  await flushPromises()
  await flushPromises()
  return { wrapper, router }
}

const button = (wrapper, text) => wrapper.findAll('button').find((b) => b.text().includes(text))
const stored = (id) => db.berthingRequests.find((r) => r.id === id)

async function giveReason(text, confirm) {
  const box = document.body.querySelector('#decision-reason')
  box.value = text
  box.dispatchEvent(new Event('input'))
  await flushPromises()
  bodyButton(confirm, { last: true }).click()
  await flushPromises()
  await flushPromises()
}

describe('actionsFor', () => {
  const staff = { id: 2, role: 'PORT_STAFF' }
  it('follows the lifecycle and keeps decisions to Port Authority Staff', () => {
    expect(actionsFor({ status: 'SUBMITTED' }, staff)).toEqual([
      'preliminary-approval',
      'return',
      'reject',
      'cancel',
    ])
    expect(actionsFor({ status: 'NEEDS_REVISION', submitted_by: 2 }, staff)).toEqual([
      'resubmit',
      'cancel',
    ])
    expect(actionsFor({ status: 'NEEDS_REVISION', submitted_by: 9 }, staff)).toEqual(['cancel'])
    expect(actionsFor({ status: 'PRELIMINARY_APPROVED' }, staff)).toEqual(['customs-approval'])
    expect(actionsFor({ status: 'CUSTOMS_APPROVED' }, staff)).toEqual([])
    expect(actionsFor({ status: 'PLAN_CONFIRMED' }, staff)).toEqual(['departure'])
    expect(actionsFor({ status: 'COMPLETED' }, staff)).toEqual([])
    expect(actionsFor({ status: 'SUBMITTED' }, { id: 1, role: 'PORT_GM' })).toEqual([])
  })

  it('finds who moved the request into a status', () => {
    const request = {
      status_history: [
        { to_status: 'SUBMITTED', changed_by: { name: 'A' } },
        { to_status: 'NEEDS_REVISION', changed_by: { name: 'B' } },
        { to_status: 'SUBMITTED', changed_by: { name: 'C' } },
      ],
    }
    expect(lastChangeTo(request, 'SUBMITTED').changed_by.name).toBe('C')
    expect(lastChangeTo(request, 'CUSTOMS_APPROVED')).toBeUndefined()
  })
})

describe('P-36 Berthing Request Details', () => {
  it('shows the request, its vessel and call, and the timeline', async () => {
    const { wrapper } = await openRequest(1552)
    const text = wrapper.text()
    expect(text).toContain('Coastal Horizon')
    expect(text).toContain('Request 1552')
    expect(text).toContain('Terminal A')
    expect(text).toContain('9074729')
    expect(text).toContain('V1552E')
    expect(text).toContain('10.5 m')
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    expect(text).toContain('Customs approval')
    expect(text).toMatch(/Recorded by Port Staff · 11 Dec 2026 · 08:35 UTC/)
    expect(button(wrapper, 'Approve preliminary')).toBeUndefined()
  })

  it('approves a submitted request and moves to customs approval', async () => {
    const { wrapper } = await openRequest(1555)
    expect(wrapper.text()).toContain('Preliminary approval')
    await button(wrapper, 'Approve preliminary').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(stored(1555).status).toBe('PRELIMINARY_APPROVED')
    expect(wrapper.text()).toContain('Record customs approval')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
  })

  it('asks for a reason before returning a request', async () => {
    const { wrapper } = await openRequest(1555)
    await button(wrapper, 'Return for revision').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Return request 1555 for revision?')
    await giveReason('   ', 'Return for revision')
    expect(document.body.textContent).toContain('Enter a reason.')
    expect(stored(1555).status).toBe('SUBMITTED')
    await giveReason('ETA is wrong', 'Return for revision')
    expect(stored(1555).status).toBe('NEEDS_REVISION')
    expect(stored(1555).status_history.at(-1).note).toBe('ETA is wrong')
    expect(wrapper.text()).toContain('Returned for revision')
    expect(wrapper.text()).toContain('ETA is wrong')
  })

  it('lets the creator resubmit a returned request', async () => {
    const { wrapper } = await openRequest(1554)
    expect(wrapper.text()).toContain('Arrival draft does not match the BAPLIE file.')
    await button(wrapper, 'Resubmit').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(stored(1554).status).toBe('SUBMITTED')
  })

  it('cancels a request after a confirmation', async () => {
    const { wrapper } = await openRequest(1555)
    await button(wrapper, 'Cancel request').trigger('click')
    await flushPromises()
    await giveReason('Call cancelled by the agent', 'Cancel request')
    expect(stored(1555).status).toBe('CANCELLED')
    expect(button(wrapper, 'Cancel request')).toBeUndefined()
  })

  it('records customs approval and waits for the entry windows on the live stream', async () => {
    const { wrapper } = await openRequest(1553)
    await button(wrapper, 'Record customs approval').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(stored(1553).status).toBe('CUSTOMS_APPROVED')
    expect(wrapper.text()).toContain('Calculating entry windows')
    notify('ENTRY_WINDOW_READY', { entity: 'berthing_request', id: 9999, outcome: 'WINDOWS_FOUND' })
    await flushPromises()
    expect(wrapper.text()).toContain('Calculating entry windows')
    notify('ENTRY_WINDOW_READY', { entity: 'berthing_request', id: 1553, outcome: 'WINDOWS_FOUND' })
    await flushPromises()
    expect(wrapper.text()).toContain('Entry windows are ready')
  })

  it('shows a failed entry-window run', async () => {
    const { wrapper } = await openRequest(1553)
    await button(wrapper, 'Record customs approval').trigger('click')
    await flushPromises()
    await flushPromises()
    notify('RUN_FAILED', { id: 1553, run_type: 'BAPLIE', error_category: 'X' })
    await flushPromises()
    expect(wrapper.text()).toContain('Calculating entry windows')
    notify('RUN_FAILED', { id: 1553, run_type: 'PART1', error_category: 'TIMEOUT' })
    await flushPromises()
    expect(wrapper.text()).toContain('Entry-window calculation failed')
  })

  it('explains a customs approval blocked by the BAPLIE manifest', async () => {
    stored(1553).manifestIncomplete = true
    const { wrapper } = await openRequest(1553)
    await button(wrapper, 'Record customs approval').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('Customs approval is blocked')
    expect(wrapper.text()).toContain('Correct the container lines')
    expect(stored(1553).status).toBe('PRELIMINARY_APPROVED')
  })

  it('offers a reload when someone else changed the request', async () => {
    const { wrapper } = await openRequest(1555)
    stored(1555).version = 'br1555-9'
    await button(wrapper, 'Approve preliminary').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(document.body.textContent).toContain('changed by someone else')
    expect(stored(1555).status).toBe('SUBMITTED')
  })

  it('shows the API message when the status moved on', async () => {
    server.use(
      http.post(`${API}/berthing-requests/:id/:action`, () =>
        problem(409, 'CONFLICT', { message_key: 'errors.berthing_requests.illegal_transition' }),
      ),
    )
    const { wrapper } = await openRequest(1555)
    await button(wrapper, 'Approve preliminary').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('This action is not allowed while the berthing request')
  })

  it('records the departure of a vessel after one more question', async () => {
    Object.assign(stored(1552), { status: 'PLAN_CONFIRMED' })
    const { wrapper } = await openRequest(1552)
    expect(wrapper.text()).toContain('Departure')
    expect(wrapper.text()).toContain('When the vessel has left, record its departure.')
    await button(wrapper, 'Vessel departed').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('Record the departure for request 1552?')
    expect(document.body.querySelector('#decision-reason')).toBeNull()
    expect(stored(1552).status).toBe('PLAN_CONFIRMED')
    bodyButton('Vessel departed', { last: true }).click()
    await flushPromises()
    await flushPromises()
    expect(stored(1552).status).toBe('COMPLETED')
    expect(wrapper.text()).toContain('The vessel has departed and the request is completed.')
    expect(button(wrapper, 'Vessel departed')).toBeUndefined()
  })

  it('explains a departure refused while a task is open', async () => {
    Object.assign(stored(1552), { status: 'PLAN_CONFIRMED', openTasks: 'yard_open' })
    const { wrapper } = await openRequest(1552)
    await button(wrapper, 'Vessel departed').trigger('click')
    await flushPromises()
    bodyButton('Vessel departed', { last: true }).click()
    await flushPromises()
    await flushPromises()
    expect(wrapper.text()).toContain('the yard work of this container ship is not finished')
    expect(stored(1552).status).toBe('PLAN_CONFIRMED')
  })

  it('shows a missing request', async () => {
    const { wrapper } = await openRequest(4242)
    expect(wrapper.text()).toContain('Request not found')
  })

  it('shows an error that can be retried', async () => {
    server.use(http.get(`${API}/berthing-requests/:id`, () => problem(403, 'FORBIDDEN')))
    const { wrapper } = await openRequest(1555)
    expect(wrapper.text()).toContain('The request could not be loaded.')
  })

  it('opens from the requests list', async () => {
    const { wrapper, router } = await mountAt('/berthing/requests', { as: 'port.staff' })
    await flushPromises()
    await flushPromises()
    await button(wrapper, 'Open').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('berthing-request')
    expect(router.currentRoute.value.params.id).toBe('1555')
  })
})
