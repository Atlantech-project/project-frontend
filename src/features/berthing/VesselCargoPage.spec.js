import { describe, it, expect, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { http } from 'msw'
import { db, problem } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { choose } from '@/mocks/select'
import { mountAt } from '@/features/users/testing'
import {
  missingParticulars,
  particularsChanges,
  particularsErrors,
  particularsForm,
  stowageOf,
} from './manifest'

const API = '/api/v1'

afterEach(() => {
  document.body.innerHTML = ''
})

async function openPage(query = '?request=1555') {
  const { wrapper, router } = await mountAt(`/berthing/vessels${query}`, { as: 'port.staff' })
  await flushPromises()
  await flushPromises()
  await flushPromises()
  return { wrapper, router }
}
const rows = (wrapper) => wrapper.findAll('tbody tr')
const button = (wrapper, text) => wrapper.findAll('button').find((b) => b.text().includes(text))

describe('manifest helpers', () => {
  it('writes the stowage position the BAPLIE way', () => {
    expect(stowageOf({ bay: 10, row: 2, tier: 82 })).toBe('010 / 02 / 82')
    expect(stowageOf({ bay: null, row: 4, tier: null })).toBe('— / 04 / —')
  })

  it('finds the particulars needed before preliminary approval', () => {
    expect(missingParticulars({ net_tonnage: 1, moulded_depth: 2 })).toEqual([])
    expect(missingParticulars({ net_tonnage: null, moulded_depth: 2 })).toEqual(['net_tonnage'])
  })

  it('sends only what changed and checks the numbers first', () => {
    const vessel = {
      name: 'A',
      call_sign: 'X1',
      flag_state: 'EG',
      loa: 210,
      beam: 32.2,
      max_draft: 11.5,
      net_tonnage: null,
      moulded_depth: 18.2,
    }
    const form = particularsForm(vessel)
    expect(particularsChanges(vessel, form)).toEqual({})
    Object.assign(form, { net_tonnage: '18000', moulded_depth: '', flag_state: 'gr' })
    expect(particularsChanges(vessel, form)).toEqual({
      net_tonnage: 18000,
      moulded_depth: null,
      flag_state: 'GR',
    })
    expect(particularsErrors({ ...form, beam: '300' }).beam).toBe('beamBelowLoa')
    expect(particularsErrors({ ...form, net_tonnage: '1.5' }).net_tonnage).toBe('whole')
    expect(particularsErrors({ ...form, loa: '' }).loa).toBe('required')
    expect(particularsErrors({ ...form, flag_state: 'EGY' }).flag_state).toBe('flag')
  })
})

describe('P-33 Vessel & Cargo Data', () => {
  it('shows the vessel and the first page of its manifest', async () => {
    const { wrapper } = await openPage()
    const text = wrapper.text()
    expect(text).toContain('Delta Hope')
    expect(text).toContain('9312341')
    expect(text).toContain('Containers from the active BAPLIE file 202.')
    expect(text).toContain('30 containers')
    expect(text).toContain('2 incomplete lines (block customs approval)')
    expect(rows(wrapper)).toHaveLength(25)
    expect(text).toContain('Showing 1–25 of 30 containers')
    expect(text).toContain("20' Dry · 22G1")
    expect(text).toContain('010 / 02 / 82')
    expect(text).toContain('Not provided')
  })

  it('pages through the manifest', async () => {
    const { wrapper } = await openPage()
    await button(wrapper, 'Next').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(rows(wrapper)).toHaveLength(5)
  })

  it('shows only the incomplete lines', async () => {
    const { wrapper } = await openPage()
    await button(wrapper, 'Show incomplete lines').trigger('click')
    await flushPromises()
    await flushPromises()
    expect(rows(wrapper)).toHaveLength(2)
    await choose(wrapper, '#manifest-full-empty', 'EMPTY')
    await flushPromises()
    await flushPromises()
    expect(rows(wrapper)).toHaveLength(5)
  })

  it('searches by container number', async () => {
    const { wrapper } = await openPage()
    const first = db.manifest[1555][0].container_number
    await wrapper.find('#manifest-search').setValue(first.slice(0, 6).toLowerCase())
    await new Promise((resolve) => setTimeout(resolve, 350))
    await flushPromises()
    await flushPromises()
    expect(rows(wrapper).length).toBeGreaterThanOrEqual(1)
    expect(rows(wrapper)[0].text()).toContain(first)
  })

  it('warns about missing particulars and saves them', async () => {
    const { wrapper } = await openPage('?request=1554')
    expect(wrapper.text()).toContain('Incomplete vessel information')
    expect(wrapper.text()).toContain('No containers')
    expect(wrapper.text()).toContain('No active BAPLIE file for this request yet')
    await button(wrapper, 'Edit vessel particulars').trigger('click')
    await flushPromises()
    const field = (name) => document.body.querySelector(`#particular-${name}`)
    field('net_tonnage').value = '15000'
    field('net_tonnage').dispatchEvent(new Event('input'))
    field('moulded_depth').value = '17.5'
    field('moulded_depth').dispatchEvent(new Event('input'))
    await flushPromises()
    document.body.querySelector('button[form="particulars-form"]').click()
    await flushPromises()
    await flushPromises()
    const vessel = db.berthingRequests.find((r) => r.id === 1554).vessel
    expect(vessel.net_tonnage).toBe(15000)
    expect(vessel.moulded_depth).toBe(17.5)
    expect(wrapper.text()).not.toContain('Incomplete vessel information')
  })

  it('checks the particulars before sending them', async () => {
    const { wrapper } = await openPage()
    await button(wrapper, 'Edit vessel particulars').trigger('click')
    await flushPromises()
    const beam = document.body.querySelector('#particular-beam')
    beam.value = '500'
    beam.dispatchEvent(new Event('input'))
    await flushPromises()
    document.body.querySelector('button[form="particulars-form"]').click()
    await flushPromises()
    expect(document.body.textContent).toContain('The beam must be less than the LOA.')
    expect(db.berthingRequests.find((r) => r.id === 1555).vessel.beam).toBe(32.2)
  })

  it('switches to another request', async () => {
    const { wrapper, router } = await openPage()
    await choose(wrapper, '#vessel-request', '1553')
    await flushPromises()
    await flushPromises()
    expect(router.currentRoute.value.query.request).toBe('1553')
    expect(wrapper.text()).toContain('Nile Star')
  })

  it('opens on the newest request without a query', async () => {
    const { wrapper } = await openPage('')
    expect(wrapper.text()).toContain('Delta Hope')
  })

  it('shows a manifest the user may not read', async () => {
    server.use(http.get(`${API}/berthing-requests/:id/containers`, () => problem(403, 'FORBIDDEN')))
    const { wrapper } = await openPage()
    expect(wrapper.text()).toContain('The manifest could not be loaded.')
  })
})
