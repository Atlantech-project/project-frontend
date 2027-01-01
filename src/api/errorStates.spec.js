// Error states (FE-103): each way a call can fail ends in the right message, in English and
// Arabic. The failures come from the mock server, the way the real API sends them.
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { http as mock, HttpResponse } from 'msw'
import { server } from '@/mocks/server'
import { signInAs } from '@/mocks/handlers'
import { i18n } from '@/i18n'
import en from '@/i18n/en.json'
import ar from '@/i18n/ar.json'
import { errorMessage, fieldMessages } from './errors'
import { http, resetCsrfCookie, setSessionLostHandler } from './http'

const URL = '*/api/v1/berthing-requests'
const { t, te } = i18n.global

const problem = (status, code, extra = {}) =>
  HttpResponse.json(
    {
      type: 'about:blank',
      title: code,
      status,
      code,
      message_key: `errors.${code.toLowerCase()}`,
      ...extra,
    },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )

async function fail(answer, call = () => http.get('/berthing-requests')) {
  server.use(mock.get(URL, answer), mock.put(`${URL}/:id`, answer))
  return call().catch((error) => error)
}

// The message in both languages.
function messages(error) {
  const text = {}
  for (const locale of ['en', 'ar']) {
    i18n.global.locale.value = locale
    text[locale] = errorMessage(error, { t, te })
  }
  i18n.global.locale.value = 'en'
  return text
}

beforeEach(() => {
  resetCsrfCookie()
  signInAs('port.staff')
})
afterEach(() => {
  i18n.global.locale.value = 'en'
  setSessionLostHandler(null)
})

describe('error states', () => {
  it('not signed in: says so and sends the user to sign in', async () => {
    const lost = vi.fn()
    setSessionLostHandler(lost)
    const error = await fail(() => problem(401, 'UNAUTHENTICATED'))
    expect(lost).toHaveBeenCalledWith(error)
    expect(messages(error)).toEqual({
      en: en.errors.unauthenticated,
      ar: ar.errors.unauthenticated,
    })
  })

  it('not allowed', async () => {
    const error = await fail(() => problem(403, 'FORBIDDEN'))
    expect(messages(error)).toEqual({ en: en.errors.forbidden, ar: ar.errors.forbidden })
  })

  it('conflict: says someone else changed it and keeps the stored version for a reload', async () => {
    const error = await fail(
      () => problem(409, 'VERSION_CONFLICT', { current: { id: 7, version: 'v2' } }),
      () => http.put('/berthing-requests/7', { version: 'v1' }),
    )
    expect(error.isConflict).toBe(true)
    expect(error.current).toEqual({ id: 7, version: 'v2' })
    expect(messages(error)).toEqual({
      en: en.errors.version_conflict,
      ar: ar.errors.version_conflict,
    })
  })

  it('a refusal with its own message_key shows that message, not the generic one', async () => {
    const error = await fail(() =>
      problem(409, 'ILLEGAL_TRANSITION', { message_key: 'errors.berthing_requests.tasks_open' }),
    )
    expect(messages(error)).toEqual({
      en: en.errors.berthing_requests.tasks_open,
      ar: ar.errors.berthing_requests.tasks_open,
    })
  })

  it('invalid input: a message for the form and one per field', async () => {
    const error = await fail(
      () =>
        problem(422, 'VALIDATION_FAILED', {
          errors: { eta: ['validation.required'], loa: ['some.unknown.rule'] },
        }),
      () => http.put('/berthing-requests/7', {}),
    )
    expect(error.isValidation).toBe(true)
    expect(messages(error)).toEqual({
      en: en.errors.validation_failed,
      ar: ar.errors.validation_failed,
    })
    expect(fieldMessages(error, { t, te })).toEqual({
      eta: en.validation.required,
      loa: en.validation.invalid,
    })
  })

  it('old app version', async () => {
    const error = await fail(() => problem(426, 'APP_UPDATE_REQUIRED'))
    expect(messages(error)).toEqual({
      en: en.errors.app_update_required,
      ar: ar.errors.app_update_required,
    })
  })

  it('no network', async () => {
    const error = await fail(() => HttpResponse.error())
    expect(error.isNetwork).toBe(true)
    expect(messages(error)).toEqual({ en: en.errors.network_error, ar: ar.errors.network_error })
  })

  it.each([
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [409, 'version_conflict'],
    [422, 'validation_failed'],
    [426, 'app_update_required'],
    [503, 'service_unavailable'],
    [502, 'server_error'],
  ])('a %i with no problem body (a proxy page) still gets its message', async (status, key) => {
    const error = await fail(() => new HttpResponse('<html>Bad gateway</html>', { status }))
    expect(messages(error)).toEqual({ en: en.errors[key], ar: ar.errors[key] })
  })
})
