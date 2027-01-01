import { describe, it, expect, afterEach, vi } from 'vitest'
import { pickDate } from '@/mocks/date'
import { flushPromises } from '@vue/test-utils'
import { http, HttpResponse } from 'msw'
import { db, problem } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { choose } from '@/mocks/select'
import { mountAt } from '@/features/users/testing'
import { badEtaRange, isFiltered, requestParams } from './requests'

const API = '/api/v1'

afterEach(() => {
  document.body.innerHTML = ''
  vi.useRealTimers()
})

async function openPage() {
  const { wrapper, router } = await mountAt('/berthing/requests', { as: 'port.staff' })
  await flushPromises()
  await vi.waitFor(() => expect(wrapper.text()).toContain('Berthing request register'))
  await flushPromises()
  return { wrapper, router }
}

const rows = (wrapper) => wrapper.findAll('tbody tr')

describe('requestParams', () => {
  it('leaves empty filters out', () => {
    expect(requestParams({ q: ' ', status: '', terminal: '', from: '', to: '' })).toEqual({
      page: 1,
      per_page: 25,
    })
  })

  it('sends the ETA range as whole UTC days', () => {
    expect(
      requestParams({
        q: 'delta',
        status: 'SUBMITTED',
        terminal: '2',
        from: '2026-12-13',
        to: '2026-12-14',
        page: 2,
      }),
    ).toEqual({
      page: 2,
      per_page: 25,
      q: 'delta',
      status: 'SUBMITTED',
      terminal_id: 2,
      eta_from: '2026-12-13T00:00:00Z',
      eta_to: '2026-12-14T23:59:59Z',
    })
  })

  it('drops a backwards ETA range instead of asking the server', () => {
    const filters = { from: '2026-12-14', to: '2026-12-13' }
    expect(badEtaRange(filters)).toBe(true)
    expect(requestParams(filters)).not.toHaveProperty('eta_from')
    expect(isFiltered({ q: '', status: '', terminal: '', from: '', to: '' })).toBe(false)
    expect(isFiltered({ status: 'SUBMITTED' })).toBe(true)
  })
})

describe('P-34 Berthing Requests', () => {
  it('lists the requests newest first with vessel, terminal, status and creator', async () => {
    const { wrapper } = await openPage()
    const list = rows(wrapper)
    expect(list).toHaveLength(6)
    expect(list[0].text()).toContain('Request 1555')
    expect(list[0].text()).toContain('Delta Hope')
    expect(list[0].text()).toContain('IMO 9312341')
    expect(list[0].text()).toContain('Terminal A')
    expect(list[0].text()).toContain('Submitted')
    expect(list[0].text()).toContain('Port Staff')
    expect(list[0].text()).toContain('12 Dec 2026')
    expect(list[0].text()).toContain('10:25 UTC')
    expect(wrapper.text()).toContain('Showing 1–6 of 6')
  })

  it('shows "—" when the creator is gone', async () => {
    const { wrapper } = await openPage()
    const rejected = wrapper.find('[data-request="1551"]')
    expect(rejected.text()).toContain('Rejected')
    expect(rejected.text()).toContain('—')
  })

  it('filters by status and terminal on the server', async () => {
    const { wrapper } = await openPage()
    await choose(wrapper, '#requests-status', 'CUSTOMS_APPROVED')
    await flushPromises()
    await vi.waitFor(() => expect(rows(wrapper)).toHaveLength(1))
    expect(rows(wrapper)[0].text()).toContain('Coastal Horizon')

    await choose(wrapper, '#requests-status', '')
    await choose(wrapper, '#requests-terminal', '2')
    await flushPromises()
    await vi.waitFor(() => expect(rows(wrapper)).toHaveLength(2))
  })

  it('searches the vessel by name after a pause in typing', async () => {
    const { wrapper } = await openPage()
    await wrapper.find('#requests-search').setValue('delta')
    await vi.waitFor(() => expect(rows(wrapper)).toHaveLength(2), { timeout: 2000 })
  })

  it('says when no request matches and clears the filters', async () => {
    const { wrapper } = await openPage()
    await pickDate(wrapper, '#requests-eta-from', '2027-01-01')
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.text()).toContain('No requests match these filters'))
    const clear = wrapper.findAll('button').find((b) => b.text() === 'Clear filters')
    await clear.trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(rows(wrapper)).toHaveLength(6))
  })

  it('warns about a backwards ETA range', async () => {
    const { wrapper } = await openPage()
    await pickDate(wrapper, '#requests-eta-from', '2026-12-14')
    await pickDate(wrapper, '#requests-eta-to', '2026-12-13')
    await flushPromises()
    expect(wrapper.text()).toContain('The end date is before the start date.')
    expect(rows(wrapper)).toHaveLength(6)
  })

  it('shows the empty state when there are no requests', async () => {
    db.berthingRequests = []
    const { wrapper } = await mountAt('/berthing/requests', { as: 'port.staff' })
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.text()).toContain('No berthing requests yet'))
  })

  it('shows the error state with a retry', async () => {
    server.use(http.get(`${API}/berthing-requests`, () => problem(403, 'FORBIDDEN')))
    const { wrapper } = await mountAt('/berthing/requests', { as: 'port.staff' })
    await flushPromises()
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain('The berthing requests could not be loaded.'),
    )
    expect(wrapper.findAll('button').some((b) => b.text().includes('Try again'))).toBe(true)
  })

  it('pages through more than 25 requests', async () => {
    const base = db.berthingRequests[0]
    db.berthingRequests = Array.from({ length: 30 }, (_, i) => ({
      ...base,
      id: 2000 + i,
      created_at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(),
    }))
    const { wrapper } = await openPage()
    expect(rows(wrapper)).toHaveLength(25)
    expect(wrapper.text()).toContain('Page 1 of 2')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Next')
      .trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(rows(wrapper)).toHaveLength(5))
    expect(wrapper.text()).toContain('Showing 26–30 of 30')
  })

  it('opens each request and offers a new one (P-35)', async () => {
    const { wrapper } = await openPage()
    expect(wrapper.text()).toContain('New request')
    expect(wrapper.findAll('tbody tr button').filter((b) => b.text() === 'Open')).toHaveLength(6)
  })

  it('reads the empty answer of a terminal-scoped user as an empty list', async () => {
    server.use(
      http.get(`${API}/berthing-requests`, () =>
        HttpResponse.json({ data: [], meta: { page: 1, per_page: 25, total: 0 } }),
      ),
    )
    const { wrapper } = await mountAt('/berthing/requests', { as: 'port.staff' })
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.text()).toContain('No berthing requests yet'))
  })
})
