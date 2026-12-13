import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { http } from 'msw'
import { answerBaplieUpload, db, problem } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { choose } from '@/mocks/select'
import { bodyButton, mountAt } from '@/features/users/testing'
import { fileParams, fileProblem } from './baplie'
import en from '@/i18n/en.json'

const API = '/api/v1'

afterEach(() => {
  document.body.innerHTML = ''
})

async function openPage(path = '/berthing/baplie') {
  const { wrapper, router } = await mountAt(path, { as: 'port.staff' })
  await flushPromises()
  await flushPromises()
  return { wrapper, router }
}

const rows = (wrapper) => wrapper.findAll('tbody tr')
const fileNamed = (name, size = 2048) => new File(['x'.repeat(size)], name)

// jsdom drops the file name from the multipart body, so the mock is told the picked one.
async function pick(wrapper, file) {
  server.use(
    http.post(`${API}/baplie-files`, async ({ request }) =>
      answerBaplieUpload(await request.text(), file.name),
    ),
  )
  const input = wrapper.find('[data-file-input]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

async function sendUpload() {
  document.body.querySelector('button[form="baplie-upload"]').click()
  await flushPromises()
  await flushPromises()
}

describe('BAPLIE helpers', () => {
  it('checks the file before it is sent', () => {
    expect(fileProblem(fileNamed('delta_hope.edi'))).toBeNull()
    expect(fileProblem(fileNamed('DELTA.BAPLIE'))).toBeNull()
    expect(fileProblem(fileNamed('manifest.pdf'))).toBe('type')
    expect(fileProblem(fileNamed('empty.edi', 0))).toBe('empty')
    expect(fileProblem({ name: 'big.edi', size: 11 * 1024 * 1024 })).toBe('size')
  })

  it('sends only the filters that are set', () => {
    expect(fileParams({ status: '', parse: '', request: '' })).toEqual({ page: 1, per_page: 25 })
    expect(fileParams({ status: 'ACTIVE', parse: 'FAILED', request: ' 1555 ', page: 2 })).toEqual({
      page: 2,
      per_page: 25,
      status: 'ACTIVE',
      parse_status: 'FAILED',
      berthing_request_id: 1555,
    })
    expect(fileParams({ request: 'abc' })).not.toHaveProperty('berthing_request_id')
  })
})

describe('P-31 BAPLIE Files', () => {
  it('lists the files newest first with their processing state', async () => {
    const { wrapper } = await openPage()
    expect(rows(wrapper)).toHaveLength(5)
    const first = rows(wrapper)[0].text()
    expect(first).toContain('File 205')
    await vi.waitFor(() =>
      expect(
        rows(wrapper)[0]
          .find('[data-file-label]')
          .text()
          .replace(/[\u2068\u2069]/g, ''),
      ).toMatch(/^BAPLIE · Sea Dawn · voyage \S+ · .+/),
    )
    expect(first).toContain('Sea Dawn')
    expect(first).toContain('Parsing in progress')
    const text = wrapper.text()
    expect(text).toContain('Unreadable content')
    expect(text).toContain('1248 containers · 3 warnings')
    expect(text).toContain('Held for review · 412 containers · 2 errors · 1 warning')
  })

  it('filters by status, processing state and request', async () => {
    const { wrapper } = await openPage()
    await choose(wrapper, '#baplie-parse', 'FAILED')
    await flushPromises()
    expect(rows(wrapper)).toHaveLength(1)
    await choose(wrapper, '#baplie-parse', '')
    await wrapper.find('#baplie-request').setValue('1555')
    await flushPromises()
    await flushPromises()
    expect(rows(wrapper)).toHaveLength(2)
  })

  it('opens filtered on one request from P-36', async () => {
    const { wrapper } = await openPage('/berthing/baplie?request=1553')
    expect(rows(wrapper)).toHaveLength(2)
    expect(wrapper.find('#baplie-request').element.value).toBe('1553')
  })

  it('uploads a file matched from its header', async () => {
    db.baplieFiles = db.baplieFiles.filter((f) => f.parse_status !== 'PENDING')
    const { wrapper } = await openPage()
    await pick(wrapper, fileNamed('sea_dawn_v2.edi'))
    expect(document.body.textContent).toContain('Upload a BAPLIE file')
    expect(document.body.textContent).toContain('sea_dawn_v2.edi')
    await sendUpload()
    expect(db.baplieFiles.at(-1).berthing_request_id).toBe(1554)
    expect(document.body.querySelector('#baplie-upload')).toBeNull()
  })

  it('asks for the request when the header matches none', async () => {
    const { wrapper } = await openPage()
    await pick(wrapper, fileNamed('unknown_vessel.edi'))
    await sendUpload()
    expect(document.body.textContent).toContain('No open berthing request matches')
    await sendUpload()
    expect(document.body.textContent).toContain('Choose the request')
    await choose(wrapper, '#baplie-upload-request', '1555')
    await sendUpload()
    expect(db.baplieFiles.at(-1).berthing_request_id).toBe(1555)
  })

  it('refuses a wrong file type before sending it', async () => {
    const { wrapper } = await openPage()
    const before = db.baplieFiles.length
    await pick(wrapper, fileNamed('manifest.pdf'))
    expect(document.body.textContent).toContain('Choose an .edi, .txt or .baplie file.')
    expect(document.body.querySelector('button[form="baplie-upload"]').disabled).toBe(true)
    expect(db.baplieFiles).toHaveLength(before)
  })

  it('explains a 409 while another file is still parsing', async () => {
    const { wrapper } = await openPage()
    await pick(wrapper, fileNamed('sea_dawn_v3.edi'))
    await sendUpload()
    expect(document.body.textContent).toContain('Upload rejected')
    expect(document.body.textContent).toContain('still waiting for its parse result')
  })

  it('shows the parse issues of a file', async () => {
    const { wrapper } = await openPage()
    const row = wrapper.find('[data-file="203"]')
    await row
      .findAll('button')
      .find((b) => b.text().includes('Issues (3)'))
      .trigger('click')
    await flushPromises()
    await flushPromises()
    expect(document.body.textContent).toContain('Parse issues · file 203')
    expect(document.body.textContent).toContain('fails the check digit')
    expect(document.body.textContent).toContain('EQD+CN (line 42)')
  })

  it('withdraws a file after a confirmation', async () => {
    const { wrapper } = await openPage()
    const row = wrapper.find('[data-file="202"]')
    await row.find('button[aria-label="Withdraw file 202"]').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('becomes active again')
    bodyButton('Withdraw file', { last: true }).click()
    await flushPromises()
    await flushPromises()
    expect(db.baplieFiles.find((f) => f.id === 202).status).toBe('WITHDRAWN')
  })

  it('explains a file used by a confirmed plan', async () => {
    db.berthingRequests.find((r) => r.id === 1555).status = 'PLAN_CONFIRMED'
    const { wrapper } = await openPage()
    await wrapper.find('button[aria-label="Withdraw file 202"]').trigger('click')
    await flushPromises()
    bodyButton('Withdraw file', { last: true }).click()
    await flushPromises()
    await flushPromises()
    expect(document.body.textContent).toContain('A confirmed plan used this file')
    expect(db.baplieFiles.find((f) => f.id === 202).status).toBe('ACTIVE')
  })

  it('reads the reason of a 409 from message_key, never from detail', async () => {
    server.use(
      http.post(`${API}/baplie-files/:id/withdraw`, () =>
        problem(409, 'CONFLICT', {
          message_key: 'errors.baplie_files.used_by_plan',
          detail: 'Reworded English text the page must not depend on.',
        }),
      ),
    )
    const { wrapper } = await openPage()
    await wrapper.find('button[aria-label="Withdraw file 202"]').trigger('click')
    await flushPromises()
    bodyButton('Withdraw file', { last: true }).click()
    await flushPromises()
    await flushPromises()
    expect(document.body.textContent).toContain(en.errors.baplie_files.used_by_plan)
    expect(document.body.textContent).not.toContain('Reworded English text')
  })

  it('shows the empty and error states', async () => {
    db.baplieFiles = []
    const { wrapper } = await openPage()
    expect(wrapper.text()).toContain('No BAPLIE files yet')
    server.use(http.get(`${API}/baplie-files`, () => problem(403, 'FORBIDDEN')))
    const second = await openPage()
    expect(second.wrapper.text()).toContain('The BAPLIE files could not be loaded.')
  })
})
