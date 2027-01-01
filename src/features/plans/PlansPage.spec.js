import { describe, it, expect, afterEach, vi } from 'vitest'
import { pickDate } from '@/mocks/date'
import { flushPromises } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { problem } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { choose } from '@/mocks/select'
import { mountAt } from '@/features/users/testing'
import { badRange, isFiltered, planParams } from './plans'

const API = '/api/v1'

afterEach(() => {
  document.body.innerHTML = ''
  vi.useRealTimers()
})

async function openPage(as = 'port.staff') {
  const { wrapper, router } = await mountAt('/plans', { as })
  await flushPromises()
  await vi.waitFor(() => expect(wrapper.text()).toContain('Plan register'))
  await flushPromises()
  return { wrapper, router }
}
const rows = (wrapper) => wrapper.findAll('tbody tr')
const planIds = (wrapper) => rows(wrapper).map((r) => Number(r.attributes('data-plan')))

describe('planParams', () => {
  it('leaves empty filters out and sends the dates as whole UTC days', () => {
    expect(planParams({ q: ' ', status: '', terminal: '', from: '', to: '' })).toEqual({
      page: 1,
      per_page: 25,
    })
    expect(
      planParams({
        q: 'nile',
        status: 'CONFIRMED',
        terminal: '1',
        from: '2027-01-01',
        to: '2027-01-02',
        page: 2,
      }),
    ).toEqual({
      page: 2,
      per_page: 25,
      q: 'nile',
      status: 'CONFIRMED',
      terminal_id: 1,
      planned_from: '2027-01-01T00:00:00Z',
      planned_to: '2027-01-02T23:59:59Z',
    })
  })

  it('drops a backwards range instead of asking the server', () => {
    const filters = { from: '2027-01-02', to: '2027-01-01' }
    expect(badRange(filters)).toBe(true)
    expect(planParams(filters)).not.toHaveProperty('planned_from')
    expect(isFiltered({ q: '', status: '', terminal: '', from: '', to: '' })).toBe(false)
  })
})

describe('P-39 Operational plans', () => {
  it('lists the plans, the last confirmed first, with their vessel, request, berth and time', async () => {
    const { wrapper } = await openPage()
    expect(planIds(wrapper)).toEqual([43, 42, 41, 40])
    const first = rows(wrapper)[0].text()
    expect(first).toContain('Nile Pearl')
    expect(first).toContain('IMO 9074729')
    expect(first).toContain('Request 1556')
    expect(first).toContain('220N')
    expect(first).toContain('Terminal A')
    expect(first).toContain('A-01')
    expect(first).toContain('Quay A1')
    expect(first).toContain('02 Jan 2027')
    expect(first).toContain('06:00 – 14:00')
    expect(first).toContain('Confirmed')
    expect(first).toContain('Port Staff')
    expect(wrapper.text()).toContain('Showing 1–4 of 4')
  })

  it('shows both days when the time at the berth runs past midnight, and dashes when unplanned', async () => {
    const { wrapper } = await openPage()
    expect(rows(wrapper)[1].text()).toContain('01 Jan 2027 – 02 Jan 2027')
    expect(rows(wrapper)[1].text()).toContain('20:00 – 04:00')
    const cancelled = rows(wrapper)[3].text()
    expect(cancelled).toContain('Cancelled')
    expect(cancelled).toContain('—')
  })

  it('filters by status and terminal', async () => {
    const { wrapper } = await openPage()
    await choose(wrapper, 'plans-status', 'COMPLETED')
    await vi.waitFor(() => expect(planIds(wrapper)).toEqual([41]))
    await choose(wrapper, 'plans-status', '')
    await choose(wrapper, 'plans-terminal', '2')
    await vi.waitFor(() => expect(planIds(wrapper)).toEqual([42]))
  })

  it('searches by vessel name after a pause in typing', async () => {
    const { wrapper } = await openPage()
    await wrapper.find('#plans-search').setValue('lotus')
    await vi.waitFor(() => expect(planIds(wrapper)).toEqual([42]), { timeout: 2000 })
  })

  it('says when the date range is backwards and does not send it', async () => {
    const { wrapper } = await openPage()
    await pickDate(wrapper, '#plans-from', '2027-01-05')
    await pickDate(wrapper, '#plans-to', '2027-01-01')
    await flushPromises()
    expect(wrapper.text()).toContain('The end is before the start.')
    expect(planIds(wrapper)).toEqual([43, 42, 41, 40])
  })

  it('opens the request (P-36) from a plan for Port Authority Staff', async () => {
    const { wrapper, router } = await openPage()
    await rows(wrapper)[2].find('button[aria-label="Open request 1550"]').trigger('click')
    await vi.waitFor(() =>
      expect(router.currentRoute.value.fullPath).toBe('/berthing/requests/1550'),
    )
  })

  it('gives the Port Admin the list without request links', async () => {
    const { wrapper } = await openPage('port.gm')
    expect(planIds(wrapper)).toEqual([43, 42, 41, 40])
    expect(rows(wrapper)[0].find('button').exists()).toBe(false)
    expect(rows(wrapper)[0].text()).toContain('Request 1556')
  })

  it("shows a terminal role only its terminal's plans, with no terminal filter", async () => {
    const { wrapper } = await openPage('terminal.admin')
    expect(planIds(wrapper)).toEqual([43, 41, 40])
    expect(wrapper.find('#plans-terminal').exists()).toBe(false)
  })

  it('has an empty state, and a filtered one with a way back', async () => {
    server.use(
      http.get(`*${API}/operational-plans`, () =>
        HttpResponse.json({ data: [], meta: { page: 1, per_page: 25, total: 0 } }),
      ),
    )
    const { wrapper } = await openPage()
    expect(wrapper.text()).toContain('No plans yet')
    await choose(wrapper, 'plans-status', 'CANCELLED')
    await vi.waitFor(() => expect(wrapper.text()).toContain('No plans match these filters'))
  })

  it('shows the error with a retry', async () => {
    server.use(http.get(`*${API}/operational-plans`, () => problem(403, 'FORBIDDEN')))
    const { wrapper } = await mountAt('/plans', { as: 'port.staff' })
    await vi.waitFor(() => expect(wrapper.text()).toContain("Plans couldn't be loaded."))
  })
})
