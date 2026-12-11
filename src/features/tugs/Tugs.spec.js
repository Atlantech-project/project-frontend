import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { http } from 'msw'
import PrimeVue from 'primevue/config'
import en from '@/i18n/en.json'
import { i18n } from '@/i18n'
import { createQueryClient } from '@/app/queryClient'
import { routes } from '@/app/router'
import { ROLES } from '@/app/roles'
import { db, problem, signInAs } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { useSessionStore } from '@/stores/session'
import { choose, selectOptions } from '@/mocks/select'
import { toastText } from '@/mocks/toast'
import { createBody, tugErrors, tugForm, tugParams, updateBody } from './tugboats'

afterEach(() => (document.body.innerHTML = ''))

// The seeded users have no tug staff; add one with the role the test needs.
function signInWithRole(role) {
  const username = role.toLowerCase()
  if (!db.users.some((u) => u.username === username))
    db.users.push({ ...db.users[0], id: 90 + db.users.length, username, name: role, role })
  return signInAs(username)
}

async function mountAt(path, role = ROLES.TUG_MANAGER) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = signInWithRole(role)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  return mount(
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
}

const button = (w, text) => w.findAll('button').find((b) => b.text().includes(text))
// The last match: a dialog's button comes after the page button with the same label.
const bodyButton = (text) =>
  [...document.body.querySelectorAll('button')].findLast((b) => b.textContent.includes(text))
function set(id, value) {
  const input = document.querySelector(id)
  input.value = value
  input.dispatchEvent(new Event('input'))
}
const ready = (w) => vi.waitFor(() => expect(w.text()).toContain('Damietta 1'))
const tug = (id) => db.tugboats.find((t) => t.id === id)

describe('P-45 helpers', () => {
  it('builds the list query and checks the tug form', () => {
    expect(tugParams({ status: '' })).toEqual({ per_page: 100 })
    expect(tugParams({ status: 'MAINTENANCE' })).toEqual({ per_page: 100, status: 'MAINTENANCE' })
    expect(tugErrors(tugForm(null))).toEqual({
      name: 'validation.required',
      tug_power: 'validation.required',
    })
    const form = { ...tugForm(null), name: 'Nile Giant', tug_power: '12.345', capacity: '0' }
    expect(tugErrors(form)).toEqual({
      tug_power: 'tugs.form.errors.number',
      capacity: 'tugs.form.errors.range',
    })
    expect(tugErrors({ ...form, tug_power: '60.5', capacity: '' })).toEqual({})
  })

  it('sends the fixed unit, an empty capacity as null, and never BUSY', () => {
    const form = { name: ' Nile Giant ', tug_power: '60.5', capacity: '', status: 'AVAILABLE' }
    expect(createBody(form)).toEqual({
      name: 'Nile Giant',
      tug_power: '60.5',
      tug_power_unit: 'BOLLARD_PULL_TONNES',
      capacity: null,
      status: 'AVAILABLE',
    })
    const busy = updateBody({ ...form, status: 'BUSY' }, 't2-1')
    expect(busy).not.toHaveProperty('status')
    expect(busy.version).toBe('t2-1')
    expect(updateBody({ ...form, status: 'MAINTENANCE' }, 't2-1').status).toBe('MAINTENANCE')
  })
})

describe('P-45 Tugboat Fleet', () => {
  it('is for the Tug Manager and the Tug Officer', () => {
    const route = routes.find((r) => r.name === 'tug-fleet')
    expect(route.meta).toMatchObject({
      pageId: 'P-45',
      roles: [ROLES.TUG_MANAGER, ROLES.TUG_OFFICER],
    })
  })

  it('lists the tugs with power, capacity, status and tug master, and filters them', async () => {
    const w = await mountAt('/tugs/fleet')
    await ready(w)
    expect(w.text()).toContain('4 tugs')
    expect(w.text()).toContain('55 t bollard pull')
    expect(w.text()).toContain('12.5')
    expect(w.text()).toContain('Karim Adel')
    expect(w.text()).toContain(en.status.UNASSIGNED)
    expect(w.text()).toContain(en.tugs.table.masterInactive)
    await choose(w, '#tugs-status', 'MAINTENANCE')
    await vi.waitFor(() => expect(w.text()).not.toContain('Damietta 1'))
    expect(w.text()).toContain('Nile Star')
  })

  it('adds a tug, checking the fields first', async () => {
    const w = await mountAt('/tugs/fleet')
    await ready(w)
    await button(w, en.tugs.add).trigger('click')
    await vi.waitFor(() => expect(document.querySelector('#tug-name')).toBeTruthy())
    bodyButton(en.tugs.form.create).click()
    await vi.waitFor(() => expect(document.body.textContent).toContain('2 fields need attention'))
    set('#tug-name', 'Nile Giant')
    set('#tug-power', '62.5')
    bodyButton(en.tugs.form.create).click()
    await vi.waitFor(() => expect(toastText()).toContain('Nile Giant added to the fleet.'))
    expect(db.tugboats.at(-1)).toMatchObject({
      name: 'Nile Giant',
      tug_power: '62.50',
      capacity: null,
      status: 'AVAILABLE',
      tug_master: null,
    })
  })

  it('edits a busy tug without sending BUSY back', async () => {
    const w = await mountAt('/tugs/fleet')
    await ready(w)
    await w.find('[aria-label="Edit Damietta 2"]').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('#tug-capacity')).toBeTruthy())
    const busy = selectOptions(w, '#tug-status').find((o) => o.value === 'BUSY')
    expect(busy.disabled).toBe(true)
    expect(document.body.textContent).toContain('Hany Sami is this tug')
    set('#tug-capacity', '14')
    bodyButton(en.tugs.form.save).click()
    await vi.waitFor(() => expect(toastText()).toContain('Damietta 2 saved.'))
    expect(tug(2)).toMatchObject({ capacity: '14.00', status: 'BUSY', version: 't2-2' })
  })

  it('deactivates a tug after asking, and activates one at once', async () => {
    const w = await mountAt('/tugs/fleet')
    await ready(w)
    await w.find('[aria-label="Deactivate Damietta 1"]').trigger('click')
    await vi.waitFor(() => expect(bodyButton(en.tugs.confirm.button)).toBeTruthy())
    expect(document.body.textContent).toContain('Damietta 1 · Tug master: Karim Adel')
    expect(tug(1).status).toBe('AVAILABLE')
    bodyButton(en.tugs.confirm.button).click()
    await vi.waitFor(() => expect(tug(1).status).toBe('INACTIVE'))
    expect(tug(1).tug_master.name).toBe('Karim Adel')
    await w.find('[aria-label="Activate Delta Pusher"]').trigger('click')
    await vi.waitFor(() => expect(tug(4).status).toBe('AVAILABLE'))
  })

  it('reloads when someone else changed the tug first', async () => {
    const w = await mountAt('/tugs/fleet')
    await ready(w)
    tug(3).version = 't3-9'
    await w.find('[aria-label="Edit Nile Star"]').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('#tug-name')).toBeTruthy())
    bodyButton(en.tugs.form.save).click()
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('This tug was changed by someone else'),
    )
  })

  it('shows the fleet read-only to the Tug Officer', async () => {
    const w = await mountAt('/tugs/fleet', ROLES.TUG_OFFICER)
    await ready(w)
    expect(w.text()).toContain(en.tugs.readOnlyTitle)
    expect(button(w, en.tugs.add)).toBeUndefined()
    expect(w.find('[aria-label="Edit Damietta 1"]').exists()).toBe(false)
    expect(w.text()).not.toContain(en.tugs.table.actions)
  })

  it('turns read-only when the licence refuses changes', async () => {
    server.use(http.patch('*/api/v1/tugboats/:tugboat', () => problem(423, 'LICENSE_READ_ONLY')))
    const w = await mountAt('/tugs/fleet')
    await ready(w)
    await w.find('[aria-label="Edit Nile Star"]').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('#tug-name')).toBeTruthy())
    bodyButton(en.tugs.form.save).click()
    await vi.waitFor(() => expect(w.text()).toContain(en.form.readOnly.title))
    expect(button(w, en.tugs.add).element.disabled).toBe(true)
  })
})
