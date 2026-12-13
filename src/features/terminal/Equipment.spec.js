import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { http } from 'msw'
import { db, problem } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { choose } from '@/mocks/select'
import { mountAt } from '@/features/users/testing'
import { availableOf, createBody, equipmentErrors, equipmentForm, updateBody } from './equipment'

afterEach(() => (document.body.innerHTML = ''))

async function openPage(as = 'terminal.admin') {
  const { wrapper } = await mountAt('/terminal/equipment', { as })
  await vi.waitFor(() => expect(wrapper.text()).toContain('Ship-to-shore crane'))
  return wrapper
}
const settle = async () => {
  await flushPromises()
  await flushPromises()
}
const row = (w, code) => w.find(`[data-equipment="${code}"]`)
const bodyButton = (text) =>
  [...document.body.querySelectorAll('button')].findLast((b) => b.textContent.includes(text))
function set(id, value) {
  const input = document.querySelector(id)
  input.value = value
  input.dispatchEvent(new Event('input'))
}

describe('P-48 helpers', () => {
  it('computes what is available and checks the quantities', () => {
    const form = { ...equipmentForm(null), equipment_category_id: 3, quantity: '5' }
    expect(availableOf(form)).toBe(5)
    expect(equipmentErrors(form, { isNew: true })).toEqual({})
    expect(
      equipmentErrors(
        { ...form, maintenance_quantity: '3', blocked_quantity: '3' },
        { isNew: true },
      ),
    ).toEqual({
      blocked_quantity: 'errors.equipment.units_exceed_quantity',
    })
    expect(equipmentErrors({ ...form, quantity: '0' }, { isNew: true }).quantity).toBe(
      'equipment.form.errors.quantity',
    )
  })

  it('checks the capabilities and builds the bodies', () => {
    const form = {
      ...equipmentForm(null),
      equipment_category_id: 3,
      quantity: '2',
      capabilities: [
        { capability_type_id: 1, value: '45.5' },
        { capability_type_id: 1, value: '1.2345' },
      ],
    }
    expect(equipmentErrors(form, { isNew: true })).toEqual({
      'capabilities.1.capability_type_id': 'equipment.form.errors.twice',
      'capabilities.1.value': 'equipment.form.errors.value',
    })
    form.capabilities.pop()
    expect(createBody(form)).toEqual({
      equipment_category_id: 3,
      quantity: 2,
      maintenance_quantity: 0,
      blocked_quantity: 0,
      capabilities: [{ capability_type_id: 1, value: 45.5 }],
    })
    expect(updateBody(form, 'e1-1')).not.toHaveProperty('equipment_category_id')
  })
})

describe('P-48 Equipment & Cranes', () => {
  it("lists the terminal's equipment with quantities and capabilities", async () => {
    const wrapper = await openPage()
    const sts = row(wrapper, 'STS')
    expect(sts.text()).toContain('Vessel handling')
    expect(sts.text()).toContain('Lift capacity: 65 t')
    expect(sts.text()).toContain('Outreach: 48 m')
    expect(
      sts
        .findAll('td')
        .map((c) => c.text())
        .slice(2, 6),
    ).toEqual(['4', '1', '0', '3'])
    expect(wrapper.text()).toContain('2 equipment types')
  })

  it('adds equipment with a capability', async () => {
    const wrapper = await openPage()
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add Equipment'))
      .trigger('click')
    await settle()
    await choose(wrapper, '#equipment-category', 3)
    set('#equipment-quantity', '6')
    set('#equipment-maintenance', '1')
    await settle()
    expect(document.body.textContent).toContain('Available: 5')
    bodyButton('Add capability').click()
    await settle()
    await choose(wrapper, '#capability-type-0', 1)
    set('#capability-value-0', '45')
    await settle()
    bodyButton('Add Equipment').click()
    await settle()
    const added = db.equipment.find((e) => e.equipment_category.code === 'RS')
    expect(added).toMatchObject({ quantity: 6, available_quantity: 5 })
    expect(added.capabilities[0]).toMatchObject({ code: 'LIFT_CAPACITY', value: 45 })
    await vi.waitFor(() => expect(row(wrapper, 'RS').exists()).toBe(true))
  })

  it('refuses more units in maintenance and blocked than the quantity', async () => {
    const wrapper = await openPage()
    await row(wrapper, 'STS').find('button').trigger('click')
    await settle()
    set('#equipment-blocked', '4')
    await settle()
    bodyButton('Save Equipment').click()
    await settle()
    expect(document.body.textContent).toContain(
      "Units in maintenance and blocked can't be more than the quantity.",
    )
    expect(db.equipment[0].blocked_quantity).toBe(0)
  })

  it('edits quantities and removes a capability', async () => {
    const wrapper = await openPage()
    await row(wrapper, 'RTG').find('button').trigger('click')
    await settle()
    set('#equipment-quantity', '12')
    document.body.querySelector('[aria-label="Remove capability 2"]').click()
    await settle()
    bodyButton('Save Equipment').click()
    await settle()
    const rtg = db.equipment.find((e) => e.id === 2)
    expect(rtg).toMatchObject({ quantity: 12, available_quantity: 11, version: 'e2-2' })
    expect(rtg.capabilities).toHaveLength(1)
  })

  it('opens the conflict dialog on a stale version', async () => {
    const wrapper = await openPage()
    db.equipment[0].version = 'e1-9'
    await row(wrapper, 'STS').find('button').trigger('click')
    await settle()
    bodyButton('Save Equipment').click()
    await settle()
    expect(document.body.textContent).toMatch(/changed/i)
  })

  it('shows the non-container terminal refusal in the dialog', async () => {
    server.use(
      http.post('/api/v1/terminals/:terminal/equipment', () =>
        problem(422, 'VALIDATION_FAILED', {
          errors: { terminal: ['errors.equipment.not_container_terminal'] },
        }),
      ),
    )
    const wrapper = await openPage()
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add Equipment'))
      .trigger('click')
    await settle()
    await choose(wrapper, '#equipment-category', 4)
    set('#equipment-quantity', '2')
    await settle()
    bodyButton('Add Equipment').click()
    await settle()
    expect(document.body.textContent).toContain('Equipment is kept for container terminals only.')
  })

  it('shows a load error', async () => {
    server.use(http.get('/api/v1/terminals/:terminal/equipment', () => problem(403, 'FORBIDDEN')))
    const { wrapper } = await mountAt('/terminal/equipment', { as: 'terminal.admin' })
    await vi.waitFor(() => expect(wrapper.text()).toContain("Couldn't load the equipment"))
  })
})
