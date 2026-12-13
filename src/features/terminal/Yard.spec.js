import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { db } from '@/mocks/handlers'
import { choose } from '@/mocks/select'
import { mountAt } from '@/features/users/testing'
import {
  layoutErrors,
  shrinks,
  slotsOf,
  stacksOf,
  yardErrors,
  zoneBody,
  zoneErrors,
  zoneForm,
} from './yard'

afterEach(() => (document.body.innerHTML = ''))

const settle = async () => {
  await flushPromises()
  await flushPromises()
}
const bodyButton = (text) =>
  [...document.body.querySelectorAll('button')].findLast((b) => b.textContent.includes(text))
const button = (wrapper, text) => wrapper.findAll('button').find((b) => b.text().includes(text))
function set(id, value) {
  const input = document.querySelector(id)
  input.value = value
  input.dispatchEvent(new Event('input'))
}
async function open(path) {
  const { wrapper } = await mountAt(path, { as: 'terminal.admin' })
  return wrapper
}

describe('yard helpers', () => {
  it('checks the yard form', () => {
    const form = {
      code: 'CY',
      name: 'Yard',
      status: 'ACTIVE',
      area: '0',
      max_floor_load: '',
      latitude: '31',
      longitude: '',
    }
    expect(yardErrors(form)).toEqual({
      area: 'yard.errors.positive',
      longitude: 'yard.errors.bothCoordinates',
    })
  })

  it('sends only the detail of the zone kind', () => {
    const form = {
      ...zoneForm(null),
      yard_zone_type_id: 5,
      code: ' R2 ',
      total_power_plugs: '160',
      imdg_classes: ['3'],
    }
    expect(zoneErrors(form, 'REEFER')).toEqual({})
    expect(zoneBody(form, 'REEFER')).toEqual({
      code: 'R2',
      yard_zone_type_id: 5,
      total_power_plugs: 160,
      power_type: null,
    })
    expect(zoneErrors({ ...form, imdg_classes: [] }, 'DANGEROUS_GOODS')).toEqual({
      imdg_classes: 'yard.errors.imdg',
    })
    expect(zoneBody({ ...form, max_length: '18' }, 'OOG', { isNew: false })).toEqual({
      code: 'R2',
      max_length: 18,
      max_width: null,
      max_height: null,
      max_weight: null,
    })
  })

  it('sizes a block and groups slots into stacks', () => {
    expect(slotsOf({ bays: '20', rows: '6', tiers: '4' })).toBe(480)
    expect(layoutErrors({ bays: '200', rows: '200', tiers: '1' })).toEqual({
      bays: 'yard.errors.tooMany',
    })
    expect(layoutErrors({ bays: '0', rows: 'x', tiers: '21' })).toEqual({
      bays: 'yard.errors.bays',
      rows: 'yard.errors.rows',
      tiers: 'yard.errors.tiers',
    })
    expect(
      shrinks({ bays: 6, rows: 4, tiers: 4, slots_count: 96 }, { bays: 6, rows: 3, tiers: 5 }),
    ).toBe(true)
    const slot = (bay, row_no, tier, status = 'ACTIVE', occupied = false) => ({
      bay,
      row_no,
      tier,
      status,
      occupied,
    })
    const grid = stacksOf([slot(1, 1, 2, 'BLOCKED'), slot(1, 1, 1), slot(2, 1, 1, 'ACTIVE', true)])
    expect(grid.bays).toEqual([1, 2])
    expect(grid.stack(1, 1)).toMatchObject({ state: 'PARTLY', blocked: 1 })
    expect(grid.stack(1, 1).slots.map((s) => s.tier)).toEqual([1, 2])
    expect(grid.stack(2, 1)).toMatchObject({ state: 'ACTIVE', occupied: 1 })
  })
})

describe('P-49 Container Yard Structure', () => {
  it('shows the yard with its zones, counted from the slots', async () => {
    const wrapper = await open('/terminal/yard')
    await vi.waitFor(() => expect(wrapper.find('[data-zone="R1"]').exists()).toBe(true))
    expect(wrapper.find('[data-yard-card]').text()).toContain('Terminal A yard · CY-A')
    expect(wrapper.find('[data-fact="slots"]').text()).toBe('289')
    const r1 = wrapper.find('[data-zone="R1"]').text()
    expect(r1).toContain('Reefer')
    expect(r1.replace(/[\u2068\u2069]/g, '')).toContain('240 power plugs · 3-phase 440 V')
    expect(wrapper.find('[data-zone="D1"]').text()).toContain('IMDG classes 3, 4.1, 8')
    expect(wrapper.find('[data-zone="O1"]').text()).toContain('L 18 m · W 5 m · H 4.5 m · 60 t')
    // Only an empty zone can be deleted.
    expect(wrapper.find('[data-zone="O1"]').text()).toContain('Delete')
    expect(wrapper.find('[data-zone="G1"]').text()).not.toContain('Delete')
  })

  it('adds a reefer zone with its rules', async () => {
    const wrapper = await open('/terminal/yard')
    await vi.waitFor(() => expect(wrapper.find('[data-zone="R1"]').exists()).toBe(true))
    await button(wrapper, 'Add Zone').trigger('click')
    await settle()
    set('#zone-code', 'R2')
    await choose(wrapper, '#zone-type', 5)
    await settle()
    bodyButton('Save Zone').click()
    await settle()
    expect(document.body.textContent).toContain('This field is required.')
    set('#zone-plugs', '160')
    await settle()
    bodyButton('Save Zone').click()
    await settle()
    const zone = db.yard.zones.find((z) => z.code === 'R2')
    expect(zone).toMatchObject({
      yard_zone_type_id: 5,
      detail: { total_power_plugs: 160, power_type: null },
    })
  })

  it('deletes an empty zone', async () => {
    const wrapper = await open('/terminal/yard')
    await vi.waitFor(() => expect(wrapper.find('[data-zone="O1"]').exists()).toBe(true))
    await wrapper.find('[aria-label="Delete zone O1"]').trigger('click')
    await settle()
    bodyButton('Delete Zone').click()
    await settle()
    expect(db.yard.zones.some((z) => z.code === 'O1')).toBe(false)
  })

  it("lists a zone's blocks and sets a new block's size", async () => {
    const wrapper = await open('/terminal/yard?zone=5')
    await vi.waitFor(() => expect(wrapper.find('[data-block="R1-B01"]').exists()).toBe(true))
    expect(wrapper.find('[data-block="R1-B01"]').text()).toContain('1 – 5')
    expect(wrapper.find('[data-block="R1-B02"]').text()).toContain('No slots yet')
    await wrapper.find('[aria-label="Set the size of block R1-B02"]').trigger('click')
    await settle()
    set('#size-bays', '10')
    set('#size-rows', '6')
    set('#size-tiers', '4')
    await settle()
    expect(wrapper.find('[data-size-preview]').text()).toContain(
      'Block R1-B02 will have 240 slots.',
    )
    await button(wrapper, 'Set Size').trigger('click')
    await settle()
    expect(db.yard.slots.filter((s) => s.yard_block_id === 4)).toHaveLength(240)
  })

  it('refuses a smaller size when a removed slot holds a container', async () => {
    const wrapper = await open('/terminal/yard?zone=3')
    await vi.waitFor(() => expect(wrapper.find('[data-block="G1-B01"]').exists()).toBe(true))
    await wrapper.find('[aria-label="Set the size of block G1-B01"]').trigger('click')
    await settle()
    set('#size-tiers', '1')
    await settle()
    expect(wrapper.find('[data-size-preview]').text()).toContain(
      'Slots outside the new size are removed',
    )
    await button(wrapper, 'Set Size').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain(
        'A slot holds a container, is blocked or is used by a placement',
      ),
    )
    expect(db.yard.slots.filter((s) => s.yard_block_id === 1)).toHaveLength(96)
  })

  it('shows the stacks of a block and blocks a free stack', async () => {
    const wrapper = await open('/terminal/yard?block=1')
    await vi.waitFor(() => expect(wrapper.find('[data-stack="1-1"]').exists()).toBe(true))
    expect(wrapper.findAll('[data-stack]')).toHaveLength(24)
    expect(wrapper.find('[data-stack="1-2"]').text()).toBe('2/4')
    await wrapper.find('[data-stack="1-1"]').trigger('click')
    await settle()
    bodyButton('Block Whole Stack').click()
    await settle()
    const stack = db.yard.slots.filter(
      (s) => s.yard_block_id === 1 && s.bay === 1 && s.row_no === 1,
    )
    expect(stack.every((s) => s.status === 'BLOCKED')).toBe(true)
  })

  it('unblocks one slot and keeps an occupied stack from being blocked', async () => {
    const wrapper = await open('/terminal/yard?block=1')
    await vi.waitFor(() => expect(wrapper.find('[data-stack="1-2"]').exists()).toBe(true))
    await wrapper.find('[data-stack="1-2"]').trigger('click')
    await settle()
    expect(bodyButton('Block Whole Stack').disabled).toBe(true)
    document.body.querySelector('[role="dialog"]') && bodyButton('Close').click()
    await settle()
    await wrapper.find('[data-stack="6-4"]').trigger('click')
    await settle()
    document.querySelector('[data-tier="3"] button').click()
    await settle()
    const slot = db.yard.slots.find(
      (s) => s.yard_block_id === 1 && s.bay === 6 && s.row_no === 4 && s.tier === 3,
    )
    expect(slot.status).toBe('ACTIVE')
  })
})
