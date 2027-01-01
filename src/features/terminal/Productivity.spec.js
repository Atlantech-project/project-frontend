import { describe, it, expect, vi, afterEach } from 'vitest'
import { pickDate } from '@/mocks/date'
import { flushPromises } from '@vue/test-utils'
import { db } from '@/mocks/handlers'
import { choose, selectOptions } from '@/mocks/select'
import { mountAt } from '@/features/users/testing'
import { overlaps, periodState, profileBody, profileErrors, profileForm } from './productivity'

afterEach(() => (document.body.innerHTML = ''))

async function openTab() {
  const { wrapper } = await mountAt('/terminal/equipment?tab=productivity', {
    as: 'terminal.admin',
  })
  await vi.waitFor(() => expect(wrapper.text()).toContain('Container ship'))
  return wrapper
}
const settle = async () => {
  await flushPromises()
  await flushPromises()
}
const bodyButton = (text) =>
  [...document.body.querySelectorAll('button')].findLast((b) => b.textContent.includes(text))
function set(id, value) {
  const input = document.querySelector(id)
  input.value = value
  input.dispatchEvent(new Event('input'))
}

describe('productivity helpers', () => {
  it('tells the period state and whether two periods share a day', () => {
    const p = { valid_from: '2026-01-01', valid_to: '2026-12-31' }
    expect(periodState(p, '2026-06-01')).toBe('CURRENT')
    expect(periodState(p, '2025-12-31')).toBe('UPCOMING')
    expect(periodState(p, '2027-01-01')).toBe('ENDED')
    expect(overlaps(p, { valid_from: '2026-12-31', valid_to: null })).toBe(true)
    expect(overlaps(p, { valid_from: '2027-01-01', valid_to: null })).toBe(false)
  })

  it('checks the form and refuses an overlap of the same vessel type only', () => {
    const others = [{ id: 1, vessel_type_id: null, valid_from: '2026-01-01', valid_to: null }]
    const form = { ...profileForm(null), productivity_rate: '28.5', valid_from: '2027-01-01' }
    expect(profileErrors(form, { others })).toEqual({
      valid_from: 'errors.productivity_profiles.overlap',
    })
    expect(profileErrors(form, { vesselTypeId: 2, others })).toEqual({})
    expect(profileErrors({ ...form, productivity_rate: '1.234' }, { vesselTypeId: 2 })).toEqual({
      productivity_rate: 'equipment.productivity.errors.rate',
    })
    expect(profileErrors({ ...form, valid_to: '2026-12-01' }, { vesselTypeId: 2 }).valid_to).toBe(
      'equipment.productivity.errors.order',
    )
    expect(profileBody(form)).toEqual({
      productivity_rate: 28.5,
      rate_unit: 'MOVES_PER_HOUR',
      fixed_overhead_minutes: 0,
      valid_from: '2027-01-01',
      valid_to: null,
    })
  })
})

describe('P-48 Productivity profiles tab', () => {
  it('lists the profiles with rate, overhead and period', async () => {
    const wrapper = await openTab()
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0].text()).toContain('Default (all vessel types)')
    expect(rows[0].text()).toContain('28 moves/h')
    expect(rows[0].text()).toContain('90 min')
    expect(rows[1].text()).toContain('Open')
  })

  it('refuses an overlapping default profile before sending', async () => {
    const wrapper = await openTab()
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add Profile'))
      .trigger('click')
    await settle()
    set('#profile-rate', '29')
    await pickDate(wrapper, '#profile-from', '2027-03-01')
    await settle()
    bodyButton('Add Profile').click()
    await settle()
    expect(document.body.textContent).toContain(
      'This period shares a day with another profile of the same vessel type.',
    )
    expect(db.productivityProfiles).toHaveLength(3)
  })

  it('closes a period and adds the next one', async () => {
    const wrapper = await openTab()
    await wrapper.find('[data-profile="3"] button').trigger('click')
    await settle()
    await pickDate(wrapper, '#profile-to', '2027-06-30')
    await settle()
    bodyButton('Save Profile').click()
    await settle()
    expect(db.productivityProfiles.find((p) => p.id === 3).valid_to).toBe('2027-06-30')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add Profile'))
      .trigger('click')
    await settle()
    set('#profile-rate', '31.25')
    set('#profile-overhead', '80')
    await pickDate(wrapper, '#profile-from', '2027-07-01')
    await settle()
    bodyButton('Add Profile').click()
    await settle()
    expect(db.productivityProfiles.at(-1)).toMatchObject({
      vessel_type_id: null,
      productivity_rate: 31.25,
      fixed_overhead_minutes: 80,
      valid_from: '2027-07-01',
      valid_to: null,
    })
  })

  it('adds a profile for a vessel type from the vessel type list', async () => {
    const wrapper = await openTab()
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add Profile'))
      .trigger('click')
    await settle()
    expect(selectOptions(wrapper, '#profile-vessel-type').map((o) => o.label)).toContain(
      'Bulk carrier',
    )
    await choose(wrapper, '#profile-vessel-type', 3)
    set('#profile-rate', '18')
    set('#profile-overhead', '60')
    await pickDate(wrapper, '#profile-from', '2027-01-01')
    await settle()
    bodyButton('Add Profile').click()
    await settle()
    expect(db.productivityProfiles.at(-1)).toMatchObject({
      vessel_type_id: 3,
      productivity_rate: 18,
    })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Bulk carrier'))
  })

  it('switches between the two tabs', async () => {
    const wrapper = await openTab()
    const equipmentTab = wrapper.findAll('nav a').find((a) => a.text() === 'Equipment')
    await equipmentTab.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Ship-to-shore crane'))
  })
})
