import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './server'
import { resetMockDb } from './handlers'
import { useToast } from '@/composables/useToast'

// Tests never reach a real server: an API call without a mock answer fails the test.
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetMockDb()
  useToast().clear()
})
afterAll(() => server.close())

// jsdom has no matchMedia; PrimeVue's Select asks it for the screen size.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })
}
