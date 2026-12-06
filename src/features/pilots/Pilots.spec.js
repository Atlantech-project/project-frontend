import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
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
import {
  addDays,
  entriesBody,
  entryErrors,
  isoDate,
  limitError,
  limitsInOrder,
  pilotErrors,
  pilotForm,
  pilotParams,
  rangeError,
} from './pilots'
import { choose, hasOption, selectValue } from '@/mocks/select'
import { toastText } from '@/mocks/toast'

afterEach(() => (document.body.innerHTML = ''))

const today = isoDate(new Date())

// The seeded users have no pilotage staff; add one with the role the test needs.
function signInWithRole(role) {
  const username = role.toLowerCase()
  if (!db.users.some((u) => u.username === username))
    db.users.push({ ...db.users[0], id: 90 + db.users.length, username, name: role, role })
  return signInAs(username)
}

async function mountAt(path, role = ROLES.PILOTAGE_MANAGER) {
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

const button = (w, text) => w.findAll('button').find((b) => b.text().includes(text))
// The last match: a dialog's button comes after the page button with the same label.
const bodyButton = (text) =>
  [...document.body.querySelectorAll('button')].findLast((b) => b.textContent.includes(text))
function set(id, value) {
  const input = document.querySelector(id)
  input.value = value
  input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'))
}
const ready = (w, text = 'Mahmoud Farid') => vi.waitFor(() => expect(w.text()).toContain(text))

describe('P-43 helpers', () => {
  it('builds the list query and checks the pilot form', () => {
    expect(pilotParams({ q: ' far ', rank: 'FIRST', status: 'inactive' })).toEqual({
      per_page: 100,
      q: 'far',
      pilot_rank: 'FIRST',
      is_active: 0,
    })
    expect(pilotErrors(pilotForm(null), { isNew: true })).toEqual({
      name: 'validation.required',
      username: 'validation.required',
      pilot_rank: 'validation.required',
    })
    const form = { ...pilotForm(null), name: 'A', username: 'No Spaces', pilot_rank: 'THIRD' }
    expect(pilotErrors(form, { isNew: true })).toEqual({ username: 'pilots.form.usernameRule' })
    expect(pilotErrors(form, { isNew: false })).toEqual({})
  })

  it('checks the schedule range and turns a run of days into entries', () => {
    expect(rangeError('2026-12-10', '2026-12-09')).toBe('pilots.schedule.errors.order')
    expect(rangeError('2026-12-01', '2027-02-01')).toBe('pilots.schedule.errors.tooLong')
    expect(rangeError('2026-12-01', '2026-12-31')).toBe('')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    const form = { user_id: '21', port_shift_id: '3', shift_date: '2026-12-30', days: '3' }
    expect(entriesBody(form).map((e) => e.shift_date)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ])
    expect(entryErrors({ ...form, days: '0' }, '2026-12-31')).toEqual({
      shift_date: 'errors.schedules.past_date',
      days: 'pilots.schedule.errors.days',
    })
  })

  it('keeps the rank limits in order, no limit counting as the largest', () => {
    expect(limitsInOrder({ FIRST: null, SECOND: 300, THIRD: 180 })).toBe(true)
    expect(limitsInOrder({ FIRST: 250, SECOND: 300, THIRD: 180 })).toBe(false)
    expect(limitsInOrder({ FIRST: null, SECOND: 300, THIRD: null })).toBe(false)
    expect(limitError('12.345')).toBe('pilots.ranks.errors.number')
    expect(limitError('0')).toBe('pilots.ranks.errors.range')
    expect(limitError('')).toBe('')
  })
})

describe('P-43 Pilot Roster', () => {
  it('is for the Pilotage Manager and the Pilotage Officer', () => {
    const route = routes.find((r) => r.name === 'pilot-roster')
    expect(route.meta).toMatchObject({
      pageId: 'P-43',
      roles: [ROLES.PILOTAGE_MANAGER, ROLES.PILOTAGE_OFFICER],
    })
  })

  it("lists the pilots with rank and today's shift, and filters them", async () => {
    db.pilotSchedules.push({
      id: 1,
      user_id: 22,
      name: 'Sara Amin',
      is_active: true,
      shift_date: today,
      port_shift: { id: 1, code: 'MOR', name: 'Morning', start_time: '06:00', end_time: '14:00' },
    })
    const { wrapper: w } = await mountAt('/pilotage/roster')
    await ready(w)
    expect(w.text()).toContain('4 pilots')
    expect(w.text()).toContain(en.pilots.ranks.FIRST)
    await vi.waitFor(() => expect(w.text()).toContain('Morning · 06:00–14:00'))
    await choose(w, '#pilots-rank', 'SECOND')
    await vi.waitFor(() => expect(w.text()).not.toContain('Mahmoud Farid'))
    expect(w.text()).toContain('Sara Amin')
  })

  it('adds a pilot and shows the one-time password once', async () => {
    const { wrapper: w } = await mountAt('/pilotage/roster')
    await ready(w)
    await button(w, en.pilots.add).trigger('click')
    await vi.waitFor(() => expect(document.querySelector('#pilot-name')).toBeTruthy())
    set('#pilot-name', 'Omar Hany')
    set('#pilot-username', 'o.hany')
    await choose(w, '#pilot-rank', 'THIRD')
    bodyButton(en.pilots.form.create).click()
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.pilots.created.title))
    expect(document.querySelector('[data-testid="one-time-password"]').textContent).toBe(
      'Xy7-one-time-pass-20',
    )
    expect(db.pilots.at(-1)).toMatchObject({ username: 'o.hany', pilot_rank: 'THIRD' })
  })

  it('promotes a pilot', async () => {
    const { wrapper: w } = await mountAt('/pilotage/roster')
    await ready(w)
    await w.find('[aria-label="Edit Laila Mansour"]').trigger('click')
    await vi.waitFor(() => expect(selectValue(w, '#pilot-rank')).toBeTruthy())
    expect(document.querySelector('#pilot-username').disabled).toBe(true)
    await choose(w, '#pilot-rank', 'SECOND')
    bodyButton(en.pilots.form.save).click()
    await vi.waitFor(() => expect(toastText()).toContain('Laila Mansour saved.'))
    expect(db.pilots.find((p) => p.id === 23).pilot_rank).toBe('SECOND')
  })

  it('deactivates a pilot after asking, and activates one at once', async () => {
    const { wrapper: w } = await mountAt('/pilotage/roster')
    await ready(w)
    await w.find('[aria-label="Deactivate Sara Amin"]').trigger('click')
    await vi.waitFor(() => expect(bodyButton(en.pilots.confirm.button)).toBeTruthy())
    expect(db.pilots.find((p) => p.id === 22).is_active).toBe(true)
    bodyButton(en.pilots.confirm.button).click()
    await vi.waitFor(() => expect(db.pilots.find((p) => p.id === 22).is_active).toBe(false))
    await w.find('[aria-label="Activate Nabil Salem"]').trigger('click')
    await vi.waitFor(() => expect(db.pilots.find((p) => p.id === 24).is_active).toBe(true))
  })

  it('shows the roster read-only to the Pilotage Officer', async () => {
    const { wrapper: w } = await mountAt('/pilotage/roster', ROLES.PILOTAGE_OFFICER)
    await ready(w)
    expect(w.text()).toContain(en.pilots.readOnlyTitle)
    expect(button(w, en.pilots.add)).toBeUndefined()
    expect(w.find('[aria-label="Edit Sara Amin"]').exists()).toBe(false)
  })

  it('adds a pilot to a shift for several days and removes one day', async () => {
    const { wrapper: w } = await mountAt('/pilotage/roster?tab=schedule')
    await vi.waitFor(() => expect(w.text()).toContain(en.pilots.schedule.empty.title))
    await button(w, en.pilots.schedule.add).trigger('click')
    await vi.waitFor(() => expect(hasOption(w, '#entry-pilot', 21)).toBe(true))
    await vi.waitFor(() => expect(hasOption(w, '#entry-shift', 3)).toBe(true))
    // An inactive pilot can't be picked.
    expect(hasOption(w, '#entry-pilot', 24)).toBe(false)
    await choose(w, '#entry-pilot', 21)
    await choose(w, '#entry-shift', 3)
    set('#entry-days', '3')
    bodyButton(en.pilots.schedule.save).click()
    await vi.waitFor(() => expect(toastText()).toContain('3 schedule entries added.'))
    expect(db.pilotSchedules.map((e) => e.shift_date)).toEqual([
      today,
      addDays(today, 1),
      addDays(today, 2),
    ])
    await vi.waitFor(() => expect(w.findAll('tbody tr')).toHaveLength(3))
    await w.find(`[aria-label="Remove Mahmoud Farid on ${today}"]`).trigger('click')
    await vi.waitFor(() => expect(db.pilotSchedules).toHaveLength(2))
  })

  it('shows a duplicate entry refused by the server', async () => {
    db.pilotSchedules.push({
      id: 7,
      user_id: 21,
      name: 'Mahmoud Farid',
      is_active: true,
      shift_date: today,
      port_shift: { id: 1, code: 'MOR', name: 'Morning', start_time: '06:00', end_time: '14:00' },
    })
    const { wrapper: w } = await mountAt('/pilotage/roster?tab=schedule')
    await vi.waitFor(() => expect(w.text()).toContain('Mahmoud Farid'))
    await button(w, en.pilots.schedule.add).trigger('click')
    await vi.waitFor(() => expect(hasOption(w, '#entry-shift', 1)).toBe(true))
    await choose(w, '#entry-pilot', 21)
    await choose(w, '#entry-shift', 1)
    bodyButton(en.pilots.schedule.save).click()
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(en.errors.schedules.duplicate),
    )
  })

  it('changes a rank limit and keeps the ranks in order', async () => {
    const { wrapper: w } = await mountAt('/pilotage/roster?tab=ranks')
    await vi.waitFor(() => expect(w.find('#rank-SECOND').exists()).toBe(true))
    expect(w.find('#rank-SECOND').element.value).toBe('300')
    await w.find('#rank-THIRD').setValue('350')
    await button(w.findAll('tbody tr').at(2), en.pilots.ranks.save).trigger('click')
    await flushPromises()
    expect(w.text()).toContain(en.errors.pilot_rank_limits.order)
    await w.find('#rank-THIRD').setValue('200')
    await button(w.findAll('tbody tr').at(2), en.pilots.ranks.save).trigger('click')
    await vi.waitFor(() => expect(db.rankLimits[2].max_vessel_loa).toBe(200))
  })

  it('turns read-only when the licence refuses changes', async () => {
    server.use(http.patch('*/api/v1/pilots/:pilot', () => problem(423, 'LICENSE_READ_ONLY')))
    const { wrapper: w } = await mountAt('/pilotage/roster')
    await ready(w)
    await w.find('[aria-label="Edit Laila Mansour"]').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('#pilot-name')).toBeTruthy())
    set('#pilot-name', 'Laila M.')
    bodyButton(en.pilots.form.save).click()
    await vi.waitFor(() => expect(w.text()).toContain(en.form.readOnly.title))
    expect(button(w, en.pilots.add).element.disabled).toBe(true)
  })
})
