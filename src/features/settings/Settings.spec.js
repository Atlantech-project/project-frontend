import { describe, it, expect, vi, afterEach } from 'vitest'
import { pickDate } from '@/mocks/date'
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
import { toastText } from '@/mocks/toast'
import {
  changedSettings,
  settingError,
  settingValue,
  settingsForm,
  shiftErrors,
  shiftForm,
} from './settings'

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
const ready = (w) =>
  vi.waitFor(() => expect(w.find('#setting-reminder_lead_minutes').exists()).toBe(true))

const INT = { setting_key: 'window', value_type: 'INT', value: 48, min: 1, max: 168 }

describe('P-62 helpers', () => {
  it('checks a value by its type and limits', () => {
    expect(settingError(INT, '0')).toBe('errors.port_settings.below_min')
    expect(settingError(INT, '200')).toBe('errors.port_settings.above_max')
    expect(settingError(INT, '1.5')).toBe('errors.port_settings.invalid_int')
    expect(settingError(INT, '')).toBe('validation.required')
    expect(settingError(INT, ' 24 ')).toBe('')
    const decimal = { value_type: 'DECIMAL', min: null, max: null }
    expect(settingError(decimal, '0.1234567')).toBe('errors.port_settings.invalid_decimal')
    expect(settingError({ value_type: 'JSON' }, '{"a":')).toBe('errors.port_settings.invalid_json')
    expect(settingError({ value_type: 'JSON' }, '[1]')).toBe('')
    const version = { setting_key: 'min_app_version', value_type: 'STRING' }
    expect(settingError(version, '1.2')).toBe('errors.port_settings.app_version_format')
  })

  it('sends each type as the API expects and finds the changed settings', () => {
    expect(settingValue(INT, ' 24 ')).toBe(24)
    expect(settingValue({ value_type: 'DECIMAL' }, ' 0.75 ')).toBe('0.75')
    expect(settingValue({ value_type: 'BOOL' }, false)).toBe(false)
    expect(settingValue({ value_type: 'JSON' }, '{"a":1}')).toEqual({ a: 1 })
    const list = [INT, { setting_key: 'on', value_type: 'BOOL', value: true }]
    const form = settingsForm(list)
    expect(form).toEqual({ window: '48', on: true })
    expect(changedSettings(list, form)).toEqual([])
    expect(changedSettings(list, { window: '48 ', on: false })).toEqual([list[1]])
  })

  it('checks a shift before sending it', () => {
    expect(shiftErrors(shiftForm(null))).toEqual({
      code: 'validation.required',
      name: 'validation.required',
      start_time: 'validation.required',
      end_time: 'validation.required',
    })
    const form = { code: 'X', name: 'X', start_time: '08:00', end_time: '08:00' }
    expect(shiftErrors(form)).toEqual({ end_time: 'settings.shifts.errors.sameTime' })
  })
})

describe('P-62 Operational Settings', () => {
  it('is a Port Admin page', () => {
    const route = routes.find((r) => r.name === 'settings')
    expect(route.meta).toMatchObject({ pageId: 'P-62', roles: [ROLES.PORT_GM] })
  })

  it('shows every setting with its type, limits and description', async () => {
    const { wrapper: w } = await mountAt('/admin/settings')
    await ready(w)
    expect(w.find('#setting-reminder_lead_minutes').element.value).toBe('120')
    expect(w.find('#setting-min_app_version').element.value).toBe('1.0.0')
    expect(w.find('#setting-weather_alerts_enabled').element.checked).toBe(true)
    expect(w.text()).toContain(en.settings.keys.reminder_lead_minutes.label)
    expect(w.text()).toContain('Between 1 and 168')
    // A key without a translated label still reads well.
    expect(w.text()).toContain('Tide safety margin m')
    expect(w.text()).toContain('Extra under-keel margin')
  })

  it('saves only the changed settings', async () => {
    const { wrapper: w } = await mountAt('/admin/settings')
    await ready(w)
    await w.find('#setting-reminder_lead_minutes').setValue('90')
    await w.find('#setting-weather_alerts_enabled').setValue(false)
    expect(w.text()).toContain('2 unsaved changes')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(toastText()).toContain(en.settings.saved.title))
    expect(toastText()).toContain('2 settings were updated.')
    const byKey = Object.fromEntries(db.portSettings.map((s) => [s.setting_key, s]))
    expect(byKey.reminder_lead_minutes.value).toBe(90)
    expect(byKey.weather_alerts_enabled.value).toBe(false)
    expect(byKey.berthing_same_call_window_hours.version).toBe('berthing_same_call_window_hours-1')
    expect(button(w, en.settings.save).element.disabled).toBe(true)
  })

  it('stops a value outside its limits before sending it', async () => {
    const { wrapper: w } = await mountAt('/admin/settings')
    await ready(w)
    await w.find('#setting-berthing_same_call_window_hours').setValue('200')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('1 field needs attention')
    expect(w.text()).toContain('Must be at most 168.')
    expect(db.portSettings.find((s) => s.setting_key.includes('same_call')).value).toBe(48)
  })

  it("shows the server's refusal on the setting it refused", async () => {
    server.use(
      http.put('*/api/v1/port-settings/:key', () =>
        problem(422, 'VALIDATION_FAILED', {
          errors: { value: ['errors.port_settings.window_not_multiple_of_step'] },
        }),
      ),
    )
    const { wrapper: w } = await mountAt('/admin/settings')
    await ready(w)
    await w.find('#setting-reminder_lead_minutes').setValue('95')
    await w.find('form').trigger('submit')
    await vi.waitFor(() =>
      expect(w.text()).toContain(en.errors.port_settings.window_not_multiple_of_step),
    )
    expect(w.find('#setting-reminder_lead_minutes').element.value).toBe('95')
  })

  it('discards the changes', async () => {
    const { wrapper: w } = await mountAt('/admin/settings')
    await ready(w)
    await w.find('#setting-reminder_lead_minutes').setValue('90')
    await button(w, en.settings.discard).trigger('click')
    expect(w.find('#setting-reminder_lead_minutes').element.value).toBe('120')
  })

  it('asks to reload when someone else saved first', async () => {
    const { wrapper: w } = await mountAt('/admin/settings')
    await ready(w)
    db.portSettings.find((s) => s.setting_key === 'reminder_lead_minutes').version = 'newer'
    await w.find('#setting-reminder_lead_minutes').setValue('90')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.conflict.reload))
  })

  it('turns read-only when the licence refuses changes', async () => {
    server.use(http.put('*/api/v1/port-settings/:key', () => problem(423, 'LICENSE_READ_ONLY')))
    const { wrapper: w } = await mountAt('/admin/settings')
    await ready(w)
    await w.find('#setting-reminder_lead_minutes').setValue('90')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(w.text()).toContain(en.form.readOnly.title))
    expect(w.find('#setting-reminder_lead_minutes').element.disabled).toBe(true)
  })

  it('lists the port shifts by start time, with the night shift ending the next day', async () => {
    const { wrapper: w } = await mountAt('/admin/settings?tab=shifts')
    await vi.waitFor(() => expect(w.text()).toContain('Morning'))
    const rows = w.findAll('tbody tr').map((r) => r.text())
    expect(rows[0]).toContain('Morning')
    expect(rows[2]).toContain('Night')
    expect(rows[2]).toContain(en.settings.shifts.nextDay)
  })

  it('adds a shift, and refuses one that overlaps', async () => {
    const { wrapper: w } = await mountAt('/admin/settings?tab=shifts')
    await vi.waitFor(() => expect(w.text()).toContain('Morning'))
    db.portShifts[2].is_active = false
    await button(w, en.settings.shifts.add).trigger('click')
    await vi.waitFor(() => expect(document.querySelector('#shift-code')).toBeTruthy())
    const set = (id, value) => {
      const input = document.querySelector(id)
      input.value = value
      input.dispatchEvent(new Event('input'))
    }
    set('#shift-code', 'EVE')
    set('#shift-name', 'Evening')
    await pickDate(w, '#shift-start', '20:00')
    await pickDate(w, '#shift-end', '23:00')
    bodyButton(en.settings.shifts.form.save).click()
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(en.errors.port_shifts.overlap),
    )
    await pickDate(w, '#shift-start', '22:00')
    await pickDate(w, '#shift-end', '04:00')
    bodyButton(en.settings.shifts.form.save).click()
    await vi.waitFor(() => expect(toastText()).toContain('Shift Evening saved.'))
    expect(db.portShifts.at(-1)).toMatchObject({ code: 'EVE', ends_next_day: true })
  })

  it('deactivates a shift and shows why one in use is refused', async () => {
    const { wrapper: w } = await mountAt('/admin/settings?tab=shifts')
    await vi.waitFor(() => expect(w.text()).toContain('Morning'))
    await w.find('[aria-label="Deactivate Morning"]').trigger('click')
    await vi.waitFor(() => expect(db.portShifts[0].is_active).toBe(false))
    server.use(
      http.patch('*/api/v1/port-shifts/:id', () =>
        problem(409, 'CONFLICT', { message_key: 'errors.port_shifts.in_use' }),
      ),
    )
    await vi.waitFor(() => expect(w.find('[aria-label="Deactivate Night"]').exists()).toBe(true))
    await w.find('[aria-label="Deactivate Night"]').trigger('click')
    await vi.waitFor(() => expect(w.text()).toContain(en.errors.port_shifts.in_use))
  })
})
