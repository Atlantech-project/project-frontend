import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import AtlMap from './AtlMap.vue'
import { boundsOf, drawable, latLng, validPoints } from './map'

afterEach(() => (document.body.innerHTML = ''))

const P = (latitude, longitude, label) => ({ latitude, longitude, label })

describe('map shapes', () => {
  it('keeps only valid points, with their place in the list', () => {
    expect(latLng(P('31.2', '29.9'))).toEqual([31.2, 29.9])
    expect(latLng(P('', '29.9'))).toBeNull()
    expect(latLng(P('91', '29.9'))).toBeNull()
    expect(validPoints([P('31.2', '29.9', 'A'), P('x', '1'), P('31.3', '29.8', 'C')])).toEqual([
      { at: [31.2, 29.9], number: 1, label: 'A' },
      { at: [31.3, 29.8], number: 3, label: 'C' },
    ])
  })

  it('draws an area from 3 points, a line from 2 and a marker from 1', () => {
    const two = [P('31.2', '29.9'), P('31.3', '29.8')]
    expect(drawable({ kind: 'area', points: two })).toBe(false)
    expect(drawable({ kind: 'line', points: two })).toBe(true)
    expect(drawable({ kind: 'marker', points: [P('31.2', '29.9')] })).toBe(true)
    expect(drawable({ kind: 'marker', points: [P('', '')] })).toBe(false)
  })

  it('finds the bounds of every valid point', () => {
    const shapes = [
      { points: [P('31.2', '29.9'), P('31.3', '29.8')] },
      { points: [P('31.25', '30.1'), P('bad', '0')] },
    ]
    expect(boundsOf(shapes)).toEqual([
      [31.2, 29.8],
      [31.3, 30.1],
    ])
    expect(boundsOf([{ points: [] }])).toBeNull()
  })
})

describe('AtlMap', () => {
  it('draws the shapes, lists them in the legend and redraws on change', async () => {
    const shapes = [
      {
        id: 'b',
        kind: 'area',
        tone: 'brand',
        name: 'Port boundary',
        points: [P('31.2', '29.8'), P('31.2', '29.9'), P('31.1', '29.9')],
        numbered: true,
      },
      { id: 'c', kind: 'line', tone: 'accent', name: 'Main channel', points: [P('31.2', '29.85')] },
    ]
    const w = mount(AtlMap, {
      props: { shapes, label: 'Map' },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    await vi.waitFor(() => expect(w.findAll('.atl-map-pin')).toHaveLength(3))
    expect(w.find('[role="region"]').attributes('aria-label')).toBe('Map')
    // The channel has one point only, so it isn't drawn or listed yet.
    expect(w.text()).toContain('Port boundary')
    expect(w.text()).not.toContain('Main channel')
    await w.setProps({
      shapes: [shapes[0], { ...shapes[1], points: [P('31.2', '29.85'), P('31.25', '29.8')] }],
    })
    await vi.waitFor(() => expect(w.text()).toContain('Main channel'))
    expect(w.findAll('path.leaflet-interactive').length).toBe(2)
    w.unmount()
  })

  it('opens on the center while there is nothing to draw', async () => {
    const w = mount(AtlMap, {
      props: { shapes: [], center: { latitude: 31.4333, longitude: 31.7833 }, label: 'Map' },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    await vi.waitFor(() => expect(w.find('.leaflet-container').exists()).toBe(true))
    await vi.waitFor(() => expect(w.vm.$el.querySelector('.leaflet-map-pane')).toBeTruthy())
    w.unmount()
  })
})
