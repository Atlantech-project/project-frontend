import { describe, it, expect, vi, afterEach } from 'vitest'
import { pickDate } from '@/mocks/date'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'
import en from '@/i18n/en.json'
import { i18n } from '@/i18n'
import { createQueryClient } from '@/app/queryClient'
import { routes } from '@/app/router'
import { ROLES } from '@/app/roles'
import { db, signInAs } from '@/mocks/handlers'
import { useSessionStore } from '@/stores/session'
import {
  berthsOf,
  constraintErrors,
  constraintForm,
  constraintParams,
  createBody,
  fromLocalInput,
  missingHardLimits,
  toLocalInput,
  updateBody,
} from './safety'
import { choose, hasOption, selectDisabled } from '@/mocks/select'
import { toastText } from '@/mocks/toast'

afterEach(() => (document.body.innerHTML = ''))

function signInWithRole(role) {
  const username = role.toLowerCase()
  if (!db.users.some((u) => u.username === username))
    db.users.push({ ...db.users[0], id: 90 + db.users.length, username, name: role, role })
  return signInAs(username)
}

async function mountAt(path, role = ROLES.MARINE_SAFETY_OFFICER) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = signInWithRole(role)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(
    { template: '<RouterView />' },
    {
      global: {
        plugins: [
          pinia,
          router,
          i18n,
          [PrimeVue, { unstyled: true }],
          [VueQueryPlugin, { queryClient: createQueryClient() }],
        ],
      },
      attachTo: document.body,
    },
  )
  return { wrapper, router }
}

const rows = (w) => w.findAll('tbody tr')
const rowOf = (w, text) => rows(w).find((r) => r.text().includes(text))
const bodyButton = (text) =>
  [...document.body.querySelectorAll('button')].findLast((b) => b.textContent.includes(text))
function set(id, value) {
  const input = document.querySelector(id)
  input.value = value
  input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'))
}
const ready = (w) => vi.waitFor(() => expect(rows(w)).toHaveLength(4))
const later = (days) => toLocalInput(new Date(Date.now() + days * 864e5).toISOString())

describe('P-59 helpers', () => {
  it('builds the list query', () => {
    expect(constraintParams({ state: '', type: '', terminal: '' })).toEqual({
      page: 1,
      per_page: 25,
    })
    expect(constraintParams({ state: 'ACTIVE', type: '2', terminal: '1', page: 2 })).toEqual({
      page: 2,
      per_page: 25,
      state: 'ACTIVE',
      constraint_type_id: 2,
      terminal_id: 1,
    })
  })

  it('checks the form against the type and the state', () => {
    const form = { ...constraintForm(null), constraint_type_id: '1', value: '2.5555' }
    expect(constraintErrors(form, { type: { unit: 'METRES' } })).toEqual({
      value: 'safety.form.valueRule',
    })
    expect(constraintErrors({ ...form, value: '120' }, { type: { unit: 'PERCENT' } })).toEqual({
      value: 'errors.safety_constraints.percent_range',
    })
    expect(
      constraintErrors({ ...form, value: '1', berth_id: '1' }, { type: { unit: 'METRES' } }),
    ).toEqual({ terminal_id: 'errors.safety_constraints.terminal_required' })
    const period = { ...form, value: '1', active_from: later(2), active_to: later(1) }
    expect(constraintErrors(period, {})).toEqual({
      active_to: 'errors.safety_constraints.period_invalid',
    })
    // In force: only the end is checked, and it can't be in the past.
    const row = { state: 'ACTIVE', active_from: new Date(Date.now() - 864e5).toISOString() }
    const active = { ...constraintForm(row), value: '', active_to: later(-0.5) }
    expect(constraintErrors(active, { row })).toEqual({
      active_to: 'errors.safety_constraints.end_in_past',
    })
  })

  it('sends only the end for a constraint in force', () => {
    const form = {
      ...constraintForm(null),
      constraint_type_id: '2',
      value: '25',
      terminal_id: '1',
      active_from: '2026-12-10T08:00',
      active_to: '',
    }
    expect(createBody(form)).toMatchObject({
      constraint_type_id: 2,
      value: 25,
      terminal_id: 1,
      berth_id: null,
      imdg_class: null,
      active_from: fromLocalInput('2026-12-10T08:00'),
      active_to: null,
    })
    expect(updateBody(form, { state: 'ACTIVE', version: 'v1' })).toEqual({
      active_to: null,
      version: 'v1',
    })
    expect(updateBody(form, { state: 'UPCOMING', version: 'v1' })).toHaveProperty('value', 25)
  })

  it('lists the hard limits with no port-wide constraint and the berths of a terminal', () => {
    const types = [
      { id: 1, is_hard_safety_limit: true, has_active_port_wide: false },
      { id: 2, is_hard_safety_limit: true, has_active_port_wide: true },
      { id: 3, is_hard_safety_limit: false, has_active_port_wide: false },
    ]
    expect(missingHardLimits(types).map((t) => t.id)).toEqual([1])
    const berths = [
      { id: 1, terminals: [{ id: 1 }] },
      { id: 2, terminals: [{ id: 1 }, { id: 2 }] },
    ]
    expect(berthsOf(berths, '2').map((b) => b.id)).toEqual([2])
    expect(berthsOf(berths, '')).toEqual([])
  })
})

describe('P-59 Safety Constraints', () => {
  it('is the Marine Safety Officer page', () => {
    const route = routes.find((r) => r.name === 'safety-constraints')
    expect(route.meta).toMatchObject({ pageId: 'P-59', roles: [ROLES.MARINE_SAFETY_OFFICER] })
  })

  it('lists the constraints with scope, value, state and the allowed actions', async () => {
    const { wrapper: w } = await mountAt('/safety/constraints')
    await ready(w)
    const wind = rowOf(w, 'At most 25 kn')
    expect(wind.text()).toContain(en.safety.types.MAX_WIND_KN)
    expect(wind.text()).toContain(en.safety.scope.portWide)
    expect(wind.text()).toContain(en.safety.table.openEnded)
    expect(wind.text()).toContain(en.safety.states.ACTIVE)
    expect(wind.text()).toContain(en.safety.table.close)
    const ukc = rowOf(w, 'At least 1.5 m')
    expect(ukc.text()).toContain('Berth A-01 · Terminal A')
    expect(ukc.text()).toContain(en.safety.states.UPCOMING)
    expect(ukc.text()).not.toContain(en.safety.table.close)
    const old = rowOf(w, 'At most 30 kn')
    expect(old.text()).toContain(en.safety.states.EXPIRED)
    expect(old.text()).toContain(en.safety.table.history)
    expect(old.text()).not.toContain(en.safety.table.edit)
    // Every hard-limit type has a port-wide constraint in force except the UKC one.
    expect(w.text()).toContain(en.safety.missing.title)
    expect(w.find('.list-disc').text()).toContain(en.safety.types.MIN_UKC_M)
  })

  it('filters by state on the server', async () => {
    const { wrapper: w } = await mountAt('/safety/constraints')
    await ready(w)
    await choose(w, '#safety-state', 'EXPIRED')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(1))
    expect(rows(w)[0].text()).toContain('At most 30 kn')
  })

  it('adds a constraint and refuses an overlapping one', async () => {
    const { wrapper: w } = await mountAt('/safety/constraints')
    await ready(w)
    await w
      .findAll('button')
      .find((b) => b.text().includes(en.safety.create))
      .trigger('click')
    await vi.waitFor(() => expect(hasOption(w, '#constraint-type', '3')).toBe(true))
    await choose(w, '#constraint-type', '3')
    set('#constraint-value', '1.2')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.safety.form.strictTitle))
    bodyButton(en.safety.form.create).click()
    await vi.waitFor(() => expect(toastText()).toContain('constraint added'))
    expect(db.safetyConstraints.at(-1)).toMatchObject({ constraint_type_id: 3, value: 1.2 })
    await vi.waitFor(() => expect(w.text()).not.toContain(en.safety.missing.title))

    // The same type and scope again overlaps the one just added.
    await w
      .findAll('button')
      .find((b) => b.text().includes(en.safety.create))
      .trigger('click')
    await vi.waitFor(() => expect(hasOption(w, '#constraint-type', '3')).toBe(true))
    await choose(w, '#constraint-type', '3')
    set('#constraint-value', '2')
    bodyButton(en.safety.form.create).click()
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(en.errors.safety_constraints.overlap),
    )
  })

  it('edits only the end of a constraint in force', async () => {
    const { wrapper: w } = await mountAt('/safety/constraints')
    await ready(w)
    await rowOf(w, 'At most 2 m')
      .findAll('button')
      .find((b) => b.text().includes(en.safety.table.edit))
      .trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.safety.form.inForceTitle))
    expect(document.querySelector('#constraint-value').disabled).toBe(true)
    expect(selectDisabled(w, '#constraint-type')).toBe(true)
    await pickDate(w, '#constraint-to', later(10))
    bodyButton(en.safety.form.save).click()
    await vi.waitFor(() => expect(toastText()).toContain('constraint saved'))
    expect(db.safetyConstraints.find((c) => c.id === 2).version).toBe('s2-2')
  })

  it('closes a constraint in force now', async () => {
    const { wrapper: w } = await mountAt('/safety/constraints')
    await ready(w)
    await rowOf(w, 'At most 25 kn')
      .findAll('button')
      .find((b) => b.text().includes(en.safety.table.close))
      .trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.safety.close.impact))
    bodyButton(en.safety.close.confirm).click()
    await vi.waitFor(() => expect(toastText()).toContain('constraint closed'))
    await vi.waitFor(() =>
      expect(rowOf(w, 'At most 25 kn').text()).toContain(en.safety.states.EXPIRED),
    )
  })

  it('opens the conflict dialog when the constraint changed meanwhile', async () => {
    const { wrapper: w } = await mountAt('/safety/constraints')
    await ready(w)
    db.safetyConstraints.find((c) => c.id === 1).version = 's1-9'
    await rowOf(w, 'At most 25 kn')
      .findAll('button')
      .find((b) => b.text().includes(en.safety.table.close))
      .trigger('click')
    await vi.waitFor(() => expect(bodyButton(en.safety.close.confirm)).toBeTruthy())
    bodyButton(en.safety.close.confirm).click()
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.conflict.body))
  })

  it('activates a tide set and shows a datum refusal', async () => {
    const { wrapper: w } = await mountAt('/safety/constraints')
    await ready(w)
    await w
      .findAll('button')
      .find((b) => b.text().includes(en.safety.tide.open))
      .trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain('DEMO-DAMIETTA-LAT'))
    // The LAT set doesn't match the CD datum of the berths and channel.
    const activate = () => [...document.body.querySelectorAll('li')]
    const buttonIn = (label, text) =>
      [
        ...activate()
          .find((li) => li.textContent.includes(label))
          .querySelectorAll('button'),
      ].find((b) => b.textContent.includes(text))
    buttonIn('DEMO-DAMIETTA-LAT', en.safety.tide.activate).click()
    await vi.waitFor(() => expect(bodyButton(en.safety.tide.confirm)).toBeTruthy())
    bodyButton(en.safety.tide.confirm).click()
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(en.errors.tide_sets.datum_mismatch),
    )
    buttonIn('EG-ALX-V3', en.safety.tide.activate).click()
    await vi.waitFor(() => expect(bodyButton(en.safety.tide.confirm)).toBeTruthy())
    bodyButton(en.safety.tide.confirm).click()
    await vi.waitFor(() => expect(toastText()).toContain('EG-ALX-V3 is now the active tide set'))
    expect(db.tideSets.find((s) => s.id === 2).is_active).toBe(true)
  })

  it('is read-only for a reader without the manage role', async () => {
    const route = routes.find((r) => r.name === 'safety-constraints')
    route.meta.roles.push(ROLES.PORT_STAFF)
    try {
      const { wrapper: w } = await mountAt('/safety/constraints', ROLES.PORT_STAFF)
      await ready(w)
      expect(w.text()).not.toContain(en.safety.create)
      expect(w.text()).not.toContain(en.safety.table.actions)
    } finally {
      route.meta.roles.pop()
    }
  })
})
