import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { http } from 'msw'
import PrimeVue from 'primevue/config'
import { i18n } from '@/i18n'
import { createQueryClient } from '@/app/queryClient'
import { routes } from '@/app/router'
import { ROLES } from '@/app/roles'
import { db, problem, signInAs } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { useSessionStore } from '@/stores/session'
import { isoDate } from '@/features/pilots/pilots'
import { byLink, createBody, freeTugs, masterErrors, masterForm, masterParams } from './tugMasters'
import { choose } from '@/mocks/select'

afterEach(() => (document.body.innerHTML = ''))

const today = isoDate(new Date())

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

const row = (w, id) => w.find(`[data-master="${id}"]`)
const rowButton = (w, id, text) =>
  row(w, id)
    .findAll('button')
    .find((b) => b.text().includes(text))
const bodyButton = (text) =>
  [...document.body.querySelectorAll('button')].findLast((b) => b.textContent.includes(text))
function set(id, value) {
  const input = document.querySelector(id)
  input.value = value
  input.dispatchEvent(new Event('input'))
}
const ready = (w, text = 'Karim Adel') => vi.waitFor(() => expect(w.text()).toContain(text))
const settle = async () => {
  await flushPromises()
  await flushPromises()
}

describe('P-46 helpers', () => {
  it('builds the list query, filters links and checks the form', () => {
    expect(masterParams({ q: ' ad ', status: 'active' })).toEqual({
      per_page: 100,
      q: 'ad',
      is_active: 1,
    })
    const rows = [
      { id: 1, tugboat: { id: 3 } },
      { id: 2, tugboat: null },
    ]
    expect(byLink(rows, 'linked').map((r) => r.id)).toEqual([1])
    expect(byLink(rows, 'unlinked').map((r) => r.id)).toEqual([2])
    expect(masterErrors(masterForm(null), { isNew: true })).toEqual({
      name: 'validation.required',
      username: 'validation.required',
    })
    const form = { ...masterForm(null), name: 'A', username: 'A.B', phone: '', tugboat_id: '3' }
    expect(createBody(form)).toEqual({ name: 'A', username: 'a.b', phone: null, tugboat_id: 3 })
  })

  it('offers only active tugs without another tug master', () => {
    const tugs = [
      { id: 1, status: 'AVAILABLE', tug_master: { user_id: 41 } },
      { id: 2, status: 'AVAILABLE', tug_master: null },
      { id: 3, status: 'INACTIVE', tug_master: null },
    ]
    expect(freeTugs(tugs, null).map((t) => t.id)).toEqual([2])
    expect(freeTugs(tugs, { id: 41 }).map((t) => t.id)).toEqual([1, 2])
  })
})

describe('P-46 Tug Master Management', () => {
  it('lists the tug masters with their tugs', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    expect(wrapper.findAll('tbody tr')).toHaveLength(4)
    expect(row(wrapper, 41).text()).toContain('Damietta 1')
    expect(row(wrapper, 41).text()).toContain('Assigned')
    expect(row(wrapper, 44).text()).toContain('Unassigned')
    expect(rowButton(wrapper, 44, 'Link Tug')).toBeTruthy()
    expect(rowButton(wrapper, 41, 'Unlink')).toBeTruthy()
    expect(rowButton(wrapper, 43, 'Link Tug')).toBeFalsy()
  })

  it('filters assigned and unassigned tug masters', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    await choose(wrapper, '#masters-link', 'unlinked')
    await settle()
    expect(wrapper.findAll('tbody tr').map((r) => r.attributes('data-master'))).toEqual([
      '43',
      '44',
    ])
  })

  it('links a free tug and refuses one taken by another tug master', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    await rowButton(wrapper, 44, 'Link Tug').trigger('click')
    await settle()
    const radio = (name) =>
      [...document.body.querySelectorAll('input[name="link-tug"]')].find((input) =>
        input.closest('label').textContent.includes(name),
      )
    expect(radio('Damietta 1').disabled).toBe(true)
    expect(radio('Delta Pusher').disabled).toBe(true)
    radio('Nile Star').click()
    await settle()
    expect(document.body.textContent).toContain('Rami Nabil → Nile Star')
    bodyButton('Confirm link').click()
    await settle()
    expect(db.tugMasters.find((m) => m.id === 44).tugboat.name).toBe('Nile Star')
    expect(db.tugboats.find((t) => t.id === 3).tug_master.user_id).toBe(44)
  })

  it('marks the tug linked now when changing it, and keeps confirm off until another is chosen', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    await rowButton(wrapper, 42, 'Change Tug').trigger('click')
    await settle()
    const label = [...document.body.querySelectorAll('input[name="link-tug"]')]
      .map((input) => input.closest('label'))
      .find((l) => l.textContent.includes('Damietta 2'))
    expect(label.textContent).toContain('Linked now')
    expect(label.querySelector('input').checked).toBe(true)
    expect(bodyButton('Confirm link').disabled).toBe(true)
  })

  it('shows the API refusal when the tug was taken meanwhile', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    await rowButton(wrapper, 44, 'Link Tug').trigger('click')
    await settle()
    const nile = [...document.body.querySelectorAll('input[name="link-tug"]')].find((input) =>
      input.closest('label').textContent.includes('Nile Star'),
    )
    nile.click()
    await settle()
    db.tugboats.find((t) => t.id === 3).tug_master = {
      user_id: 41,
      name: 'Karim Adel',
      is_active: true,
    }
    bodyButton('Confirm link').click()
    await settle()
    expect(document.body.textContent).toContain(
      'This tug already has a tug master. Unlink it first.',
    )
  })

  it('unlinks a tug', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    await rowButton(wrapper, 42, 'Unlink').trigger('click')
    await settle()
    expect(document.body.textContent).toContain('Damietta 2 becomes free')
    bodyButton('Unlink Tug').click()
    await settle()
    expect(db.tugMasters.find((m) => m.id === 42).tugboat).toBeNull()
    expect(db.tugboats.find((t) => t.id === 2).tug_master).toBeNull()
  })

  it('adds a tug master with a free tug and shows the one-time password', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add Tug Master'))
      .trigger('click')
    await settle()
    set('#master-name', 'Samy Fouad')
    set('#master-username', 's.fouad')
    await choose(wrapper, '#master-tug', 3)
    await settle()
    bodyButton('Add Tug Master').click()
    await settle()
    expect(document.querySelector('[data-testid="one-time-password"]').textContent).toBe(
      'Tg4-one-time-pass-20',
    )
    expect(db.tugMasters.some((m) => m.username === 's.fouad')).toBe(true)
  })

  it('deactivates a linked tug master after saying the tug becomes free', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    await rowButton(wrapper, 41, 'Deactivate').trigger('click')
    await settle()
    expect(document.body.textContent).toContain('Damietta 1 becomes free')
    bodyButton('Deactivate Tug Master').click()
    await settle()
    const master = db.tugMasters.find((m) => m.id === 41)
    expect(master.is_active).toBe(false)
    expect(master.tugboat).toBeNull()
  })

  it('opens the conflict dialog on a stale version', async () => {
    const { wrapper } = await mountAt('/tugs/masters')
    await ready(wrapper)
    db.tugMasters.find((m) => m.id === 42).version = 'm42-9'
    await rowButton(wrapper, 42, 'Unlink').trigger('click')
    await settle()
    bodyButton('Unlink Tug').click()
    await settle()
    expect(document.body.textContent).toMatch(/changed/i)
  })

  it('is read-only for the Tug Officer', async () => {
    const { wrapper } = await mountAt('/tugs/masters', ROLES.TUG_OFFICER)
    await ready(wrapper)
    expect(wrapper.text()).toContain('View only')
    expect(wrapper.text()).not.toContain('Add Tug Master')
    expect(rowButton(wrapper, 44, 'Link Tug')).toBeFalsy()
  })

  it('schedules a tug master on a shift', async () => {
    const { wrapper } = await mountAt('/tugs/masters?tab=shifts')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Tug master shifts'))
    await vi.waitFor(
      () => expect(wrapper.text()).toContain('No tug master is on a shift in these dates.'),
      { timeout: 3000 },
    )
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Add to Schedule'))
      .trigger('click')
    await settle()
    await choose(wrapper, '#entry-pilot', 44)
    await choose(wrapper, '#entry-shift', 1)
    await settle()
    bodyButton('Add to Schedule').click()
    await settle()
    await vi.waitFor(() => expect(db.tugSchedules).toHaveLength(1))
    expect(db.tugSchedules[0]).toMatchObject({ user_id: 44, shift_date: today })
  })

  it('shows a load error', async () => {
    server.use(http.get('/api/v1/tug-masters', () => problem(403, 'FORBIDDEN')))
    const { wrapper } = await mountAt('/tugs/masters')
    await vi.waitFor(() => expect(wrapper.text()).toContain("Couldn't load the tug masters"))
  })
})
