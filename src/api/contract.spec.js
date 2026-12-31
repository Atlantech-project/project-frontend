// The app against the API contract (FE-035). contracts/port-api.yaml is a copy of the backend's
// OpenAPI file; when the backend changes it, these tests fail in CI until the app follows.
import { describe, it, expect, beforeEach } from 'vitest'
import { ROLES } from '@/app/roles'
import { REQUEST_MOVES, db, handlers, signInAs } from '@/mocks/handlers'
import { NEW_PASSWORD, TEMP_PASSWORD } from '@/mocks/fixtures'
import { loadSpec, operations, schemaErrors } from '../../scripts/api-contract.mjs'
import { generate } from '../../scripts/api-types.mjs'
import { changePassword, fetchMe, login } from './auth'
import { http, resetCsrfCookie } from './http'
import { fetchSystemInfo } from './system'
import { createResource } from './resource'
import { ERROR_CODES, OPERATIONS } from './types.gen'
import generated from './types.gen.js?raw'
import en from '@/i18n/en.json'
import ar from '@/i18n/ar.json'

const spec = loadSpec()
const ops = operations(spec)
const responseOf = (id) => ops.find((op) => op.id === id).response

// The app's own source (no tests, no mock API, not the generated file).
const sources = Object.entries(
  import.meta.glob('/src/**/*.{js,vue}', { query: '?raw', import: 'default', eager: true }),
).filter(([file]) => !/\.spec\.js$|\/mocks\/|types\.gen\.js$/.test(file))

// Every `http.get('/x')` and `createResource('/x')` in the app, as 'GET /x'.
function endpointsUsed() {
  const used = new Set()
  for (const [, code] of sources) {
    for (const [, method, path] of code.matchAll(
      /\bhttp\.(get|post|put|patch|delete)\(\s*'([^']+)'/g,
    ))
      used.add(`${method.toUpperCase()} ${path}`)
    for (const [, path] of code.matchAll(/\bcreateResource\(\s*'([^']+)'/g)) used.add(`GET ${path}`)
  }
  return [...used].sort()
}

beforeEach(() => resetCsrfCookie())

describe('generated API types', () => {
  it('are up to date with contracts/port-api.yaml (run `pnpm api:types`)', async () => {
    expect(generated).toBe(await generate(spec))
  })

  it('list every endpoint of the contract', () => {
    expect(Object.keys(OPERATIONS)).toEqual(ops.map((op) => op.id))
    expect(OPERATIONS.authLogin).toEqual({ method: 'POST', path: '/auth/login' })
  })
})

describe('the app follows the contract', () => {
  const known = Object.values(OPERATIONS).map((op) => `${op.method} ${op.path}`)

  it('finds the endpoints the app calls', () => {
    expect(endpointsUsed()).toEqual(expect.arrayContaining(['GET /auth/me', 'POST /auth/login']))
  })

  it.each(endpointsUsed())('%s exists in the contract', (endpoint) => {
    expect(known).toContain(endpoint)
  })

  it('knows the same roles as the API', () => {
    const roles = spec.components.schemas.UserProfile.properties.role.enum.filter(Boolean)
    expect(Object.values(ROLES).sort()).toEqual([...roles].sort())
  })

  it('only uses error codes the API has', () => {
    const codes = sources.flatMap(([, code]) =>
      [...code.matchAll(/code === '([A-Z_]+)'|^\s+\d{3}: '([A-Z_]+)',$/gm)].map(
        (m) => m[1] ?? m[2],
      ),
    )
    expect(codes.length).toBeGreaterThan(5)
    expect(ERROR_CODES).toEqual(expect.arrayContaining([...new Set(codes)]))
  })
})

// FE-101: tests only reach the mock API (an unknown call fails the test), so a mock route that is
// not in the contract would hide an app call the real API does not have.
describe('the mock API only answers routes of the contract', () => {
  const shape = (method, path) => `${method} ${path.replace(/\{[^}]+\}|:[A-Za-z]+/g, '{}')}`
  const known = new Set(ops.map((op) => shape(op.method, op.path)))
  const routes = handlers
    .map((handler) => handler.info)
    .filter((info) => typeof info.path === 'string' && info.path.includes('/api/v1/'))
    .flatMap(({ method, path }) => {
      const local = path.replace(/^.*\/api\/v1/, '')
      // One mock answers every P-36 decision (POST /berthing-requests/:id/:action).
      const paths = local.endsWith('/:action')
        ? Object.keys(REQUEST_MOVES).map((move) => local.replace(':action', move))
        : [local]
      return paths.map((p) => shape(method, p))
    })

  it('finds the mock routes', () => {
    expect(routes.length).toBeGreaterThan(50)
  })

  it.each([...new Set(routes)].sort())('%s', (route) => {
    expect(known.has(route)).toBe(true)
  })
})

// FE-101: every message_key the contract names has English and Arabic text, so a new backend
// refusal never reaches the user as a raw key.
describe('every message_key in the contract is translated', () => {
  const text = (messages, key) => key.split('.').reduce((node, part) => node?.[part], messages)
  const raw = JSON.stringify(spec)
  // 'errors.port_settings.*' names a group of keys, not one key.
  const keys = [...new Set(raw.match(/errors\.[a-z0-9_]+(?:\.[a-z0-9_]+)*/g))].filter(
    (key) => !raw.includes(`${key}.*`),
  )

  it('finds the keys', () => {
    expect(keys.length).toBeGreaterThan(40)
  })

  it.each(keys.sort())('%s', (key) => {
    expect(typeof text(en, key), `en ${key}`).toBe('string')
    expect(typeof text(ar, key), `ar ${key}`).toBe('string')
  })
})

describe('the mock API answers in the shape of the contract', () => {
  it('system info', async () => {
    expect(schemaErrors(spec, responseOf('systemInfo'), await fetchSystemInfo())).toEqual([])
  })

  it('sign-in, profile and change password', async () => {
    const profile = await login({ username: 'port.gm', password: TEMP_PASSWORD })
    expect(schemaErrors(spec, responseOf('authLogin'), profile)).toEqual([])
    expect(schemaErrors(spec, responseOf('authMe'), await fetchMe())).toEqual([])
    const changed = await changePassword({
      currentPassword: TEMP_PASSWORD,
      newPassword: NEW_PASSWORD,
      confirmation: NEW_PASSWORD,
    })
    expect(schemaErrors(spec, responseOf('authChangePassword'), changed)).toEqual([])
  })

  it('audit log list', async () => {
    signInAs('port.gm')
    const { data: body } = await http.get('/audit-logs', { params: { per_page: 5 } })
    expect(body.data).toHaveLength(5)
    expect(schemaErrors(spec, responseOf('auditLogsList'), body)).toEqual([])
    const { items, meta } = await createResource('/audit-logs').list({ per_page: 5 })
    expect({ items: items.length, total: meta.total }).toEqual({ items: 5, total: body.meta.total })
  })

  it('errors are problem+json', async () => {
    const error = await http.get('/auth/me', { skipSessionLost: true }).catch((e) => e)
    expect(schemaErrors(spec, { $ref: '#/components/schemas/Problem' }, error.problem)).toEqual([])
    signInAs('port.gm')
    const invalid = await changePassword({}).catch((e) => e)
    expect(invalid.isValidation).toBe(true)
    expect(
      schemaErrors(spec, { $ref: '#/components/schemas/ValidationProblem' }, invalid.problem),
    ).toEqual([])
  })

  it('the checker reports a wrong shape', () => {
    const row = { ...db.auditLogs[0], action: 'RENAMED', occurred_at: undefined }
    delete row.occurred_at
    expect(
      schemaErrors(spec, { $ref: '#/components/schemas/AuditLogEntry' }, { ...row, id: 'x' }),
    ).toEqual([
      '$.occurred_at: missing',
      '$.id: expected integer, got string',
      expect.stringContaining('$.action: "RENAMED" is not one of'),
    ])
  })
})
