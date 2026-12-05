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
import { terminalErrors, terminalForm, terminalParams } from './terminals'
import { choose, selectDisabled } from '@/mocks/select'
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

describe('P-27 helpers', () => {
  it('builds the list query from the filters', () => {
    expect(terminalParams({ q: ' ct ', type: 'CONTAINER', status: 'inactive' })).toEqual({
      per_page: 100,
      q: 'ct',
      terminal_type: 'CONTAINER',
      is_active: 0,
    })
  })

  it('checks code and type only when creating', () => {
    const form = { ...terminalForm(null), name: 'Terminal D' }
    expect(terminalErrors(form, { isNew: true })).toEqual({
      code: 'validation.required',
      terminal_type: 'validation.required',
    })
    expect(terminalErrors(form, { isNew: false })).toEqual({})
    expect(
      terminalErrors(
        { ...form, boundary: [{ latitude: '31', longitude: '29' }] },
        { isNew: false },
      ),
    ).toEqual({ boundary: 'points.errors.boundaryPoints' })
  })
})

describe('P-27 Terminal Management', () => {
  it('is a Port Admin page for the list, create and edit', () => {
    for (const name of ['terminals', 'terminal-new', 'terminal-edit']) {
      const route = routes.find((r) => r.name === name)
      expect(route.meta).toMatchObject({ pageId: 'P-27', roles: [ROLES.PORT_GM] })
    }
  })

  it('lists terminals with type, berths and status, and filters them', async () => {
    const { wrapper: w } = await mountAt('/admin/terminals')
    await vi.waitFor(() => expect(w.text()).toContain('Terminal A'))
    expect(w.text()).toContain('CT-A')
    expect(w.text()).toContain(en.terminals.types.NON_CONTAINER)
    expect(w.text()).toContain('3 terminals')
    await choose(w, '#terminals-type', 'NON_CONTAINER')
    await vi.waitFor(() => expect(w.text()).not.toContain('Terminal A'))
    expect(w.text()).toContain('Terminal C')
  })

  it('shows the empty state when no terminal matches', async () => {
    db.terminals = []
    const { wrapper: w } = await mountAt('/admin/terminals')
    await vi.waitFor(() => expect(w.text()).toContain(en.terminals.empty.title))
  })

  it('creates a terminal and goes back to the list', async () => {
    const { wrapper: w, router } = await mountAt('/admin/terminals/new')
    await w.find('#terminal-code').setValue('CT-D')
    await w.find('#terminal-name').setValue('Terminal D')
    await choose(w, '#terminal-type', 'CONTAINER')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('terminals'))
    expect(toastText()).toContain('CT-D')
    expect(db.terminals.find((t) => t.code === 'CT-D')).toMatchObject({
      name: 'Terminal D',
      terminal_type: 'CONTAINER',
      boundary_coordinates: null,
    })
  })

  it('shows the server checks on the form', async () => {
    const { wrapper: w } = await mountAt('/admin/terminals/new')
    await w.find('#terminal-code').setValue('CT-A')
    await w.find('#terminal-name').setValue('Another')
    await choose(w, '#terminal-type', 'CONTAINER')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(w.text()).toContain(en.validation.unique))
  })

  it('edits the name, keeps code and type fixed, and lists the berths', async () => {
    const { wrapper: w, router } = await mountAt('/admin/terminals/1')
    await vi.waitFor(() => expect(w.find('#terminal-name').element.value).toBe('Terminal A'))
    expect(w.find('#terminal-code').element.disabled).toBe(true)
    expect(selectDisabled(w, '#terminal-type')).toBe(true)
    expect(w.findAll('[id^="boundary-"][id$="-latitude"]')).toHaveLength(4)
    expect(w.text()).toContain('A2')
    await w.find('#terminal-name').setValue('Terminal Alpha')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('terminals'))
    expect(db.terminals[0].name).toBe('Terminal Alpha')
    expect(db.terminals[0].code).toBe('CT-A')
  })

  it('deactivates a terminal', async () => {
    const { wrapper: w } = await mountAt('/admin/terminals/2')
    await vi.waitFor(() => expect(button(w, en.terminals.form.deactivate)).toBeTruthy())
    await button(w, en.terminals.form.deactivate).trigger('click')
    await vi.waitFor(() => expect(db.terminals[1].is_active).toBe(false))
    await vi.waitFor(() => expect(button(w, en.terminals.form.activate)).toBeTruthy())
  })

  it('asks to reload when someone else saved first', async () => {
    const { wrapper: w } = await mountAt('/admin/terminals/1')
    await vi.waitFor(() => expect(w.find('#terminal-name').exists()).toBe(true))
    db.terminals[0].version = 't1-9'
    await w.find('#terminal-name').setValue('Other')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.conflict.reload))
  })

  it('turns read-only when the licence refuses changes', async () => {
    server.use(http.put('*/api/v1/terminals/:terminal', () => problem(423, 'LICENSE_READ_ONLY')))
    const { wrapper: w } = await mountAt('/admin/terminals/1')
    await vi.waitFor(() => expect(w.find('#terminal-name').exists()).toBe(true))
    await w.find('#terminal-name').setValue('Other')
    await w.find('form').trigger('submit')
    await flushPromises()
    await vi.waitFor(() => expect(w.text()).toContain(en.form.readOnly.title))
    expect(w.find('#terminal-name').element.disabled).toBe(true)
  })
})
