import { describe, it, expect, vi, afterEach } from 'vitest'
import { pickDate } from '@/mocks/date'
import { flushPromises } from '@vue/test-utils'
import { db } from '@/mocks/handlers'
import { choose } from '@/mocks/select'
import { mountAt } from '@/features/users/testing'
import { cleanImo, imoValid, requestBody, requestErrors, requestForm } from './requestForm'

afterEach(() => (document.body.innerHTML = ''))

const settle = async () => {
  await flushPromises()
  await flushPromises()
}
const button = (wrapper, text) => wrapper.findAll('button').find((b) => b.text().includes(text))
async function type(wrapper, id, value) {
  await wrapper.find(id).setValue(value)
}
async function fillCall(wrapper, { terminal = 1, voyage = '041E' } = {}) {
  await choose(wrapper, '#request-terminal', terminal)
  await type(wrapper, '#request-voyage', voyage)
  await pickDate(wrapper, '#request-eta', '2027-01-10T08:00')
  await type(wrapper, '#request-arrival-draft', '10.2')
  await type(wrapper, '#request-block-coefficient', '0.68')
  await type(wrapper, '#request-gross-tonnage', '35000')
  await type(wrapper, '#request-deadweight', '42000')
  await settle()
}
async function find(wrapper, imo) {
  await type(wrapper, '#vessel-imo', imo)
  await button(wrapper, 'Find Vessel').trigger('click')
  await settle()
}

describe('request form helpers', () => {
  it('checks the IMO check digit', () => {
    expect(imoValid('9312341')).toBe(true)
    expect(imoValid('9312342')).toBe(false)
    expect(cleanImo(' imo 9312341')).toBe('9312341')
  })

  it('applies the container and draft rules', () => {
    const form = {
      ...requestForm(null),
      requested_terminal_id: 3,
      carrier_voyage_number: '18N',
      requested_eta: '2027-01-10T08:00',
      arrival_draft: '13',
      block_coefficient: '0.8',
      gross_tonnage: '30000',
      deadweight_tonnes: '50000',
      loading_container_count: '10',
    }
    expect(requestErrors(form, { maxDraft: 12.8, isContainer: false })).toEqual({
      arrival_draft: 'errors.berthing_requests.arrival_draft_exceeds_max',
      cargo: 'errors.berthing_requests.cargo_required',
    })
    expect(requestBody(form, { isContainer: false })).not.toHaveProperty('loading_container_count')
    expect(requestBody(form, { isContainer: true }).loading_container_count).toBe(10)
  })
})

describe('P-35 Berthing Request Form', () => {
  it('creates a request for a stored container vessel, sending its stored particulars', async () => {
    const { wrapper } = await mountAt('/berthing/requests/new', { as: 'port.staff' })
    await settle()
    await find(wrapper, '9312341')
    expect(wrapper.find('[data-vessel-summary]').text()).toContain('Delta Hope')
    await fillCall(wrapper, { voyage: '099w' })
    expect(wrapper.find('#request-container-count').exists()).toBe(true)
    await button(wrapper, 'Submit Request').trigger('click')
    await settle()
    const saved = db.berthingRequests.at(-1)
    expect(saved).toMatchObject({
      status: 'SUBMITTED',
      carrier_voyage_number: '099W',
      requested_terminal_id: 1,
      vessel: { id: 77, name: 'Delta Hope' },
    })
    await vi.waitFor(() => expect(wrapper.text()).toContain(`Request ${saved.id}`))
  })

  it('refuses a wrong check digit before looking up', async () => {
    const { wrapper } = await mountAt('/berthing/requests/new', { as: 'port.staff' })
    await settle()
    await find(wrapper, '9312342')
    expect(wrapper.text()).toContain('The IMO number must be 7 digits with a correct check digit.')
    expect(wrapper.find('[data-vessel-summary]').exists()).toBe(false)
  })

  it("needs cargo for a bulk carrier and offers only the terminal's cargo types", async () => {
    const { wrapper } = await mountAt('/berthing/requests/new?imo=9315020', { as: 'port.staff' })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Nile Grain'))
    await fillCall(wrapper, { terminal: 3, voyage: '18N' })
    expect(wrapper.find('#request-container-count').exists()).toBe(false)
    await button(wrapper, 'Submit Request').trigger('click')
    await settle()
    expect(wrapper.text()).toContain(
      'A vessel that is not a container ship needs at least one cargo line.',
    )
    await button(wrapper, 'Add Cargo Line').trigger('click')
    await settle()
    await choose(wrapper, '#cargo-type-0', 4)
    await type(wrapper, '#cargo-quantity-0', '42000')
    await button(wrapper, 'Submit Request').trigger('click')
    await settle()
    expect(db.berthingRequests.at(-1)).toMatchObject({
      vessel: { id: 90 },
      cargo: [
        { cargo_type_id: 4, operation: 'DISCHARGE', quantity: 42000, quantity_unit: 'TONNES' },
      ],
    })
  })

  it('adds a new vessel with the request', async () => {
    const { wrapper } = await mountAt('/berthing/requests/new', { as: 'port.staff' })
    await settle()
    await find(wrapper, '9444443')
    expect(wrapper.text()).toContain('No stored vessel with IMO 9444443')
    await type(wrapper, '#vessel-name', 'Red Sea Star')
    await choose(wrapper, '#vessel-type', 1)
    await type(wrapper, '#vessel-call-sign', 'sure1')
    await type(wrapper, '#vessel-loa', '200')
    await type(wrapper, '#vessel-beam', '210')
    await type(wrapper, '#vessel-max_draft', '11')
    await fillCall(wrapper, { voyage: '1A' })
    await button(wrapper, 'Submit Request').trigger('click')
    await settle()
    expect(wrapper.text()).toContain('The beam must be less than the LOA.')
    await type(wrapper, '#vessel-beam', '30')
    await button(wrapper, 'Submit Request').trigger('click')
    await settle()
    expect(db.berthingRequests.at(-1).vessel).toMatchObject({
      imo_number: '9444443',
      name: 'Red Sea Star',
      call_sign: 'SURE1',
      vessel_type: { code: 'CONTAINER' },
    })
  })

  it("shows the API's voyage refusal", async () => {
    const { wrapper } = await mountAt('/berthing/requests/new?imo=9312341', { as: 'port.staff' })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Delta Hope'))
    await fillCall(wrapper, { voyage: 'V1555E' })
    await button(wrapper, 'Submit Request').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain(
        'The vessel already has an open request with this carrier voyage number.',
      ),
    )
  })

  it('edits a submitted request and keeps its vessel', async () => {
    const { wrapper } = await mountAt('/berthing/requests/1555/edit', { as: 'port.staff' })
    await vi.waitFor(() => expect(wrapper.find('#request-voyage').exists()).toBe(true))
    expect(wrapper.text()).toContain('Editing permitted')
    expect(wrapper.find('#vessel-imo').exists()).toBe(false)
    expect(wrapper.find('#request-voyage').element.value).toBe('V1555E')
    await type(wrapper, '#request-arrival-draft', '9.8')
    await button(wrapper, 'Save Changes').trigger('click')
    await settle()
    const saved = db.berthingRequests.find((r) => r.id === 1555)
    expect(saved.arrival_draft).toBe(9.8)
    expect(saved.version).toBe('br1555-2')
  })

  it('closes editing after preliminary approval', async () => {
    const approved = db.berthingRequests.find((r) => r.status === 'PRELIMINARY_APPROVED')
    const { wrapper } = await mountAt(`/berthing/requests/${approved.id}/edit`, {
      as: 'port.staff',
    })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Editing window closed'))
    expect(button(wrapper, 'Save Changes').attributes('disabled')).toBeDefined()
  })
})
