import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { http, HttpResponse } from 'msw'
import PrimeVue from 'primevue/config'
import en from '@/i18n/en.json'
import { i18n } from '@/i18n'
import { createQueryClient } from '@/app/queryClient'
import { routes } from '@/app/router'
import { ROLES } from '@/app/roles'
import { db, problem, signInAs } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { useSessionStore } from '@/stores/session'
import { boundaryPoints, boundaryPolygon, moveRow } from '@/components/points/points'
import { channelErrors, channelForm, profileErrors, profileForm } from './portProfile'
import { toastText } from '@/mocks/toast'

afterEach(() => (document.body.innerHTML = ''))

async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().user = signInAs('port.gm')
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/admin/port-profile')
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
  await vi.waitFor(() => expect(wrapper.find('#port-name').exists()).toBe(true))
  return wrapper
}

const button = (w, text) => w.findAll('button').find((b) => b.text().includes(text))

describe('P-26 helpers', () => {
  it('turns the GeoJSON boundary into points and back, closing the ring', () => {
    const polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [29.8, 31.2],
          [29.9, 31.2],
          [29.9, 31.1],
          [29.8, 31.2],
        ],
      ],
    }
    const points = boundaryPoints(polygon)
    expect(points).toEqual([
      { latitude: '31.2', longitude: '29.8' },
      { latitude: '31.2', longitude: '29.9' },
      { latitude: '31.1', longitude: '29.9' },
    ])
    expect(boundaryPolygon(points)).toEqual(polygon)
    expect(boundaryPolygon([])).toBeNull()
    expect(boundaryPoints(null)).toEqual([])
  })

  it('moves rows within the list only', () => {
    expect(moveRow(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moveRow(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
  })

  it('checks the profile before sending it', () => {
    const form = { ...profileForm(null), name: 'Port', timezone: 'Africa/Cairo' }
    expect(profileErrors({ ...form, latitude: '95', longitude: 'x' })).toEqual({
      latitude: 'points.errors.latitudeRange',
      longitude: 'validation.numeric',
    })
    expect(
      profileErrors({
        ...form,
        latitude: '31',
        longitude: '29',
        boundary: [{ latitude: '31', longitude: '29' }],
      }),
    ).toEqual({ boundary: 'points.errors.boundaryPoints' })
  })

  it('checks the channel and its waypoints', () => {
    const form = channelForm({
      name: 'Main',
      depth: -2,
      width: 220,
      depth_datum: 'CD',
      speed_limit_knots: 8,
      waypoints: [
        { sequence_order: 2, label: 'B', latitude: 95, longitude: 29 },
        { sequence_order: 1, label: 'b', latitude: 31, longitude: 29 },
      ],
    })
    expect(form.waypoints.map((w) => w.latitude)).toEqual(['31', '95'])
    expect(channelErrors(form)).toEqual({
      depth: 'portProfile.errors.positive',
      'waypoints.1.label': 'portProfile.errors.labelTaken',
      'waypoints.1.latitude': 'points.errors.latitudeRange',
    })
  })
})

describe('P-26 Port Profile & Navigation Channel', () => {
  it('is a Port Admin page', () => {
    const route = routes.find((r) => r.name === 'port-profile')
    expect(route.meta).toMatchObject({ pageId: 'P-26', roles: [ROLES.PORT_GM] })
  })

  it('shows the profile, the channel and its waypoints in order', async () => {
    const w = await mountPage()
    expect(w.find('#port-name').element.value).toBe('Alexandria Port')
    expect(w.find('#channel-name').element.value).toBe('Main entrance channel')
    expect(w.find('#waypoints-0-label').element.value).toBe('Fairway Buoy')
    expect(w.find('#waypoints-3-label').element.value).toBe('Turning Basin')
    expect(w.findAll('[id^="boundary-"][id$="-latitude"]')).toHaveLength(4)
    expect(w.text()).toContain('Africa/Cairo')
  })

  it('stops invalid values before sending them', async () => {
    const w = await mountPage()
    await w.find('#channel-depth').setValue('-2')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('1 field needs attention')
    expect(w.text()).toContain(en.portProfile.errors.positive)
    expect(db.channels[0].depth).toBe(14.5)
  })

  it('saves the profile, the channel and the reordered waypoints', async () => {
    const w = await mountPage()
    await w.find('#port-name').setValue('Alexandria Main Port')
    await w.find('#channel-width').setValue('240')
    const waypoints = w
      .findAll('section')
      .filter((s) => s.find('#waypoints-0-label').exists())
      .at(-1)
    await button(waypoints, en.points.moveDown).trigger('click')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(toastText()).toContain(en.portProfile.saved.title))
    expect(db.portProfile.name).toBe('Alexandria Main Port')
    expect(db.channels[0].width).toBe(240)
    expect(db.channels[0].waypoints.map((p) => p.label)).toEqual([
      'Outer Gate',
      'Fairway Buoy',
      'Inner Gate',
      'Turning Basin',
    ])
    expect(db.channels[0].waypoints[0].sequence_order).toBe(1)
  })

  it('adds a new channel with its waypoints', async () => {
    const w = await mountPage()
    await button(w, en.portProfile.channel.add).trigger('click')
    await w.find('#channel-name').setValue('East channel')
    await w.find('#channel-depth').setValue('12')
    await w.find('#channel-width').setValue('150')
    await w.find('#channel-datum').setValue('CD')
    await w.find('#channel-speed').setValue('6')
    await button(w, en.portProfile.waypoints.add).trigger('click')
    await w.find('#waypoints-0-label').setValue('East Buoy')
    await w.find('#waypoints-0-latitude').setValue('31.3')
    await w.find('#waypoints-0-longitude').setValue('29.95')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(toastText()).toContain(en.portProfile.saved.title))
    const added = db.channels.find((c) => c.name === 'East channel')
    expect(added).toMatchObject({ depth: 12, is_active: true })
    expect(added.waypoints).toEqual([
      { sequence_order: 1, label: 'East Buoy', latitude: 31.3, longitude: 29.95 },
    ])
  })

  it('deactivates a channel', async () => {
    const w = await mountPage()
    await button(w, en.portProfile.channel.deactivate).trigger('click')
    await vi.waitFor(() => expect(db.channels[0].is_active).toBe(false))
    await vi.waitFor(() => expect(button(w, en.portProfile.channel.activate)).toBeTruthy())
  })

  it('asks to reload when someone else saved first', async () => {
    const w = await mountPage()
    db.portProfile.version = 'newer'
    await w.find('#port-name').setValue('Other name')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.conflict.reload))
  })

  it('turns read-only when the licence refuses changes', async () => {
    server.use(http.put('*/api/v1/port-profile/:id', () => problem(423, 'LICENSE_READ_ONLY')))
    const w = await mountPage()
    await w.find('#port-name').setValue('Other name')
    await w.find('form').trigger('submit')
    await vi.waitFor(() => expect(w.text()).toContain(en.form.readOnly.title))
    expect(w.find('#port-name').element.disabled).toBe(true)
  })

  it('shows an error with retry when loading fails', async () => {
    server.use(http.get('*/api/v1/navigation-channels', () => HttpResponse.error()))
    const pinia = createPinia()
    setActivePinia(pinia)
    useSessionStore().user = signInAs('port.gm')
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/admin/port-profile')
    const w = mount(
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
      },
    )
    await vi.waitFor(() => expect(w.text()).toContain(en.portProfile.loadError), { timeout: 4000 })
  })
})
