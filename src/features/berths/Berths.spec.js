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
import { berthErrors, berthForm, berthParams, createBody, updateBody } from './berths'
import { choose, hasOption } from '@/mocks/select'
import { toastText } from '@/mocks/toast'

afterEach(() => (document.body.innerHTML = ''))

async function mountAt(path) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = signInAs('port.gm')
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
const bodyButton = (text) =>
  [...document.body.querySelectorAll('button')].find((b) => b.textContent.includes(text))

async function fillNew(w, values = {}) {
  const v = {
    code: 'A-05',
    length: '310',
    water_depth: '14',
    max_vessel_loa: '290',
    depth_datum: 'CD',
    ...values,
  }
  await w.find('#berth-code').setValue(v.code)
  for (const field of ['length', 'water_depth', 'max_vessel_loa', 'depth_datum'])
    await w.find(`#berth-${field}`).setValue(v[field])
}

describe('P-28 helpers', () => {
  it('builds the list query from the filters', () => {
    expect(berthParams({ q: ' a- ', terminal: '2', status: 'MAINTENANCE' })).toEqual({
      per_page: 100,
      q: 'a-',
      terminal_id: 2,
      status: 'MAINTENANCE',
    })
    expect(berthParams({ q: '', terminal: '', status: '' })).toEqual({ per_page: 100 })
  })

  it('checks the berth before sending it', () => {
    const form = { ...berthForm(null), depth_datum: 'CD' }
    expect(berthErrors(form, { isNew: true })).toEqual({
      code: 'validation.required',
      terminal_ids: 'berths.errors.terminals',
      length: 'validation.required',
      water_depth: 'validation.required',
      max_vessel_loa: 'validation.required',
    })
    const filled = {
      ...form,
      terminal_ids: [1],
      length: '300',
      water_depth: '0',
      max_vessel_loa: '310',
      latitude: '31.2',
    }
    expect(berthErrors(filled, { isNew: false })).toEqual({
      water_depth: 'berths.errors.positive',
      max_vessel_loa: 'errors.berths.loa_exceeds_length',
      longitude: 'validation.required',
    })
    expect(
      berthErrors({ ...filled, water_depth: '12.555', latitude: '' }, { isNew: false }),
    ).toEqual({
      water_depth: 'berths.errors.decimals',
      max_vessel_loa: 'errors.berths.loa_exceeds_length',
    })
  })

  it('sends numbers, null for an empty name or location, and the version on update', () => {
    const form = {
      ...berthForm(null),
      code: ' A-05 ',
      terminal_ids: [2, 1],
      length: '310',
      water_depth: '14.5',
      depth_datum: 'CD',
      max_vessel_loa: '290',
    }
    expect(createBody(form)).toEqual({
      code: 'A-05',
      name: null,
      length: 310,
      water_depth: 14.5,
      depth_datum: 'CD',
      max_vessel_loa: 290,
      latitude: null,
      longitude: null,
      terminal_ids: [2, 1],
    })
    expect(updateBody(form, 'b1-1')).not.toHaveProperty('code')
    expect(updateBody(form, 'b1-1').version).toBe('b1-1')
  })
})

describe('P-28 Berth Management', () => {
  it('is a Port Admin page for the list, create and edit', () => {
    for (const name of ['berths', 'berth-new', 'berth-edit']) {
      const route = routes.find((r) => r.name === name)
      expect(route.meta).toMatchObject({ pageId: 'P-28', roles: [ROLES.PORT_GM] })
    }
  })

  it('lists berths with their terminals, measures and status, and filters them', async () => {
    const { wrapper: w } = await mountAt('/admin/berths')
    await vi.waitFor(() => expect(w.text()).toContain('A-01'))
    expect(w.text()).toContain('4 berths')
    expect(w.text()).toContain('Terminal A, Terminal B')
    expect(w.text()).not.toContain('31.2102, 29.857')
    expect(w.text()).toContain('14.5 · CD')
    expect(w.find('[data-status="MAINTENANCE"]').exists()).toBe(true)
    await vi.waitFor(() => expect(hasOption(w, '#berths-terminal', 3)).toBe(true))
    await choose(w, '#berths-terminal', 2)
    await vi.waitFor(() => expect(w.text()).not.toContain('A-01'))
    expect(w.text()).toContain('A-02')
    expect(w.text()).toContain('B-01')
  })

  it('shows the filtered empty state and clears it', async () => {
    const { wrapper: w } = await mountAt('/admin/berths')
    await vi.waitFor(() => expect(w.text()).toContain('A-01'))
    await choose(w, '#berths-status', 'INACTIVE')
    await choose(w, '#berths-terminal', 1)
    await vi.waitFor(() => expect(w.text()).toContain(en.berths.empty.filteredTitle))
    await button(w, en.berths.empty.clear).trigger('click')
    await vi.waitFor(() => expect(w.text()).toContain('A-01'))
  })

  it('deactivates a berth from the list after asking', async () => {
    const { wrapper: w } = await mountAt('/admin/berths')
    await vi.waitFor(() => expect(w.text()).toContain('A-01'))
    await w.find('[aria-label="Deactivate berth A-01"]').trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain('Deactivate berth A-01?'))
    expect(db.berths[0].status).toBe('ACTIVE')
    bodyButton(en.berths.confirm.deactivate.button).click()
    await vi.waitFor(() => expect(db.berths[0].status).toBe('INACTIVE'))
    await vi.waitFor(() => expect(toastText()).toContain('Berth A-01 is inactive.'))
  })

  it('activates a berth from the list at once', async () => {
    const { wrapper: w } = await mountAt('/admin/berths')
    await vi.waitFor(() => expect(w.text()).toContain('C-03'))
    await w.find('[aria-label="Activate berth C-03"]').trigger('click')
    await vi.waitFor(() => expect(db.berths[3].status).toBe('ACTIVE'))
  })

  it('creates a shared berth and goes back to the list', async () => {
    const { wrapper: w, router } = await mountAt('/admin/berths/new')
    await vi.waitFor(() => expect(w.find('#berth-terminal-1').exists()).toBe(true))
    await fillNew(w)
    await w.find('#berth-name').setValue('Quay A5')
    await w.find('#berth-terminal-1').setValue(true)
    await w.find('#berth-terminal-2').setValue(true)
    await w.find('#berth-latitude').setValue('31.2112')
    await w.find('#berth-longitude').setValue('29.859')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('berths'))
    expect(toastText()).toContain('A-05')
    const added = db.berths.find((b) => b.code === 'A-05')
    expect(added).toMatchObject({
      name: 'Quay A5',
      length: 310,
      max_vessel_loa: 290,
      status: 'ACTIVE',
      latitude: 31.2112,
    })
    expect(added.terminals.map((t) => t.code)).toEqual(['CT-A', 'CT-B'])
  })

  it('stops a max LOA longer than the berth before sending', async () => {
    const { wrapper: w } = await mountAt('/admin/berths/new')
    await vi.waitFor(() => expect(w.find('#berth-terminal-1').exists()).toBe(true))
    await fillNew(w, { max_vessel_loa: '400' })
    await w.find('#berth-terminal-1').setValue(true)
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain(en.errors.berths.loa_exceeds_length)
    expect(db.berths).toHaveLength(4)
  })

  it('shows the server checks on the form', async () => {
    const { wrapper: w } = await mountAt('/admin/berths/new')
    await vi.waitFor(() => expect(w.find('#berth-terminal-1').exists()).toBe(true))
    await fillNew(w, { code: 'A-01', depth_datum: 'LAT' })
    await w.find('#berth-terminal-1').setValue(true)
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(w.text()).toContain(en.validation.unique))
    expect(w.text()).toContain(en.errors.berths.datum_mismatch)
  })

  it('edits a berth, keeps the code fixed and replaces its terminals', async () => {
    const { wrapper: w, router } = await mountAt('/admin/berths/2')
    await vi.waitFor(() => expect(w.find('#berth-length').element.value).toBe('300'))
    expect(w.find('#berth-code').element.disabled).toBe(true)
    expect(w.text()).toContain(en.berths.form.plansTitle)
    expect(w.find('#berth-terminal-2').element.checked).toBe(true)
    await w.find('#berth-terminal-2').setValue(false)
    await w.find('#berth-length').setValue('305')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('berths'))
    expect(db.berths[1]).toMatchObject({ code: 'A-02', length: 305 })
    expect(db.berths[1].terminals.map((t) => t.id)).toEqual([1])
  })

  it('offers maintenance and deactivate for an active berth, after the edits are saved', async () => {
    const { wrapper: w } = await mountAt('/admin/berths/1')
    await vi.waitFor(() => expect(button(w, en.berths.actions.maintenance)).toBeTruthy())
    expect(button(w, en.berths.actions.activate)).toBeUndefined()
    await w.find('#berth-length').setValue('330')
    expect(button(w, en.berths.actions.maintenance).element.disabled).toBe(true)
    await w.find('#berth-length').setValue('320')
    await button(w, en.berths.actions.maintenance).trigger('click')
    await vi.waitFor(() => expect(bodyButton(en.berths.confirm.maintenance.button)).toBeTruthy())
    bodyButton(en.berths.confirm.maintenance.button).click()
    await vi.waitFor(() => expect(db.berths[0].status).toBe('MAINTENANCE'))
    await vi.waitFor(() => expect(button(w, en.berths.actions.activate)).toBeTruthy())
  })

  it('shows why a removed terminal is refused', async () => {
    server.use(
      http.put('*/api/v1/berths/:berth', () =>
        problem(409, 'CONFLICT', { message_key: 'errors.berths.terminal_in_use' }),
      ),
    )
    const { wrapper: w } = await mountAt('/admin/berths/2')
    await vi.waitFor(() => expect(w.find('#berth-terminal-2').exists()).toBe(true))
    await w.find('#berth-terminal-2').setValue(false)
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(w.text()).toContain(en.errors.berths.terminal_in_use))
  })

  it('asks to reload when someone else saved first', async () => {
    const { wrapper: w } = await mountAt('/admin/berths/1')
    await vi.waitFor(() => expect(w.find('#berth-name').exists()).toBe(true))
    db.berths[0].version = 'b1-9'
    await w.find('#berth-name').setValue('Other')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.conflict.reload))
  })

  it('turns read-only when the licence refuses changes', async () => {
    server.use(http.put('*/api/v1/berths/:berth', () => problem(423, 'LICENSE_READ_ONLY')))
    const { wrapper: w } = await mountAt('/admin/berths/1')
    await vi.waitFor(() => expect(w.find('#berth-name').exists()).toBe(true))
    await w.find('#berth-name').setValue('Other')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(w.text()).toContain(en.form.readOnly.title))
    expect(w.find('#berth-name').element.disabled).toBe(true)
  })
})
