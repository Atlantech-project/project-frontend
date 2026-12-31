import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { i18n } from '@/i18n'
import AtlDateInput from './AtlDateInput.vue'
import AtlInput from './AtlInput.vue'
import { monthGrid, outOfRange } from './dateParts'

const opts = { global: { plugins: [i18n] }, attachTo: document.body }
const panel = () => document.querySelector('[role="dialog"]')
const day = (key) => document.querySelector(`[data-day="${key}"]`)
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))

function field(props = {}, value = '') {
  const model = ref(value)
  const w = mount(AtlDateInput, {
    ...opts,
    props: {
      id: 'when',
      label: 'When',
      ...props,
      modelValue: model.value,
      'onUpdate:modelValue': (v) => {
        model.value = v
        w.setProps({ modelValue: v })
      },
    },
  })
  return { w, model }
}

afterEach(() => {
  document.body.innerHTML = ''
  i18n.global.locale.value = 'en'
  vi.useRealTimers()
})

describe('dateParts', () => {
  it('lays a month out in six weeks from the chosen first weekday', () => {
    const monday = monthGrid({ y: 2027, m: 0 }, 1)
    expect(monday).toHaveLength(42)
    expect(monday[0]).toEqual({ y: 2026, m: 11, d: 28 })
    expect(monthGrid({ y: 2027, m: 0 }, 6)[0]).toEqual({ y: 2026, m: 11, d: 26 })
  })

  it('limits days by the day part of min and max', () => {
    const range = { min: '2027-01-05', max: '2027-01-10T08:00' }
    expect(outOfRange({ y: 2027, m: 0, d: 4 }, range)).toBe(true)
    expect(outOfRange({ y: 2027, m: 0, d: 10 }, range)).toBe(false)
    expect(outOfRange({ y: 2027, m: 0, d: 11 }, range)).toBe(true)
  })
})

describe('AtlDateInput', () => {
  it('shows the value like the rest of the app, or a placeholder', async () => {
    const { w } = field({}, '2027-01-02')
    expect(w.get('#when').text()).toBe('02 Jan 2027')
    await w.setProps({ modelValue: '' })
    expect(w.get('#when').text()).toBe('Pick a date')
    expect(field({ mode: 'datetime' }, '2027-01-02T06:30').w.get('#when').text()).toBe(
      '02 Jan 2027 · 06:30',
    )
    expect(field({ mode: 'time' }, '20:00').w.get('#when').text()).toBe('20:00')
  })

  it('shows Arabic month names with Latin digits', async () => {
    i18n.global.locale.value = 'ar'
    const { w } = field({}, '2027-01-02')
    await nextTick()
    expect(w.get('#when').text()).toBe('02 يناير 2027')
  })

  it('opens a calendar on the chosen month and picks a day', async () => {
    const { w, model } = field({}, '2027-01-02')
    await w.get('#when').trigger('click')
    expect(panel().textContent).toContain('January 2027')
    expect(day('2027-01-02').getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(day('2027-01-02'))
    day('2027-01-15').click()
    await nextTick()
    expect(model.value).toBe('2027-01-15')
    expect(panel()).toBeNull()
  })

  it('moves between months and days from the keyboard', async () => {
    const { w, model } = field({}, '2027-01-31')
    await w.get('#when').trigger('click')
    key(day('2027-01-31'), 'ArrowRight')
    await nextTick()
    expect(panel().textContent).toContain('February 2027')
    key(document.activeElement, 'PageDown')
    await nextTick()
    key(document.activeElement, 'Enter')
    await nextTick()
    expect(model.value).toBe('2027-03-01')
  })

  it('cannot pick a day before min', async () => {
    const { w, model } = field({ min: '2027-01-10' }, '2027-01-12')
    await w.get('#when').trigger('click')
    expect(day('2027-01-09').disabled).toBe(true)
    day('2027-01-09').click()
    expect(model.value).toBe('2027-01-12')
  })

  it('sets the time with the hour and minute boxes', async () => {
    const { w, model } = field({ mode: 'datetime' }, '2027-01-02T06:00')
    await w.get('#when').trigger('click')
    const hour = document.querySelector('#when-hour')
    hour.value = '9'
    hour.dispatchEvent(new Event('change'))
    key(document.querySelector('#when-minute'), 'ArrowDown')
    await nextTick()
    expect(model.value).toBe('2027-01-02T09:59')
    day('2027-01-03').click()
    await nextTick()
    expect(model.value).toBe('2027-01-03T09:59')
    expect(panel()).not.toBeNull()
  })

  it('clears, and closes on Escape with the focus back on the field', async () => {
    const { w, model } = field({ mode: 'time' }, '20:00')
    await w.get('#when').trigger('click')
    expect(document.querySelector('[role="grid"]')).toBeNull()
    key(panel(), 'Escape')
    await nextTick()
    await nextTick()
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(w.get('#when').element)
    await w.get('#when').trigger('click')
    ;[...panel().querySelectorAll('button')].find((b) => b.textContent.includes('Clear')).click()
    await nextTick()
    expect(model.value).toBe('')
  })

  it('stays shut when disabled', async () => {
    const { w } = field({ disabled: true }, '2027-01-02')
    await w.get('#when').trigger('click')
    expect(panel()).toBeNull()
  })
})

describe('AtlInput with a date type', () => {
  it('never renders the browser picker', () => {
    for (const type of ['date', 'datetime-local', 'time']) {
      const w = mount(AtlInput, { ...opts, props: { id: 'x', label: 'X', type } })
      expect(w.find('input').exists()).toBe(false)
      expect(w.findComponent(AtlDateInput).exists()).toBe(true)
      w.unmount()
    }
  })
})
