import { describe, it, expect, vi, afterEach } from 'vitest'
import { http as mswHttp } from 'msw'
import en from '@/i18n/en.json'
import { routes } from '@/app/router'
import { ROLES } from '@/app/roles'
import { db, problem } from '@/mocks/handlers'
import { server } from '@/mocks/server'
import { inBrowser, listAllUsers, userParams, withRole, withTerminal } from './users'
import { bodyButton, mountAt } from './testing'
import { choose, hasOption } from '@/mocks/select'

const rows = (w) => w.findAll('tbody tr')

afterEach(() => (document.body.innerHTML = ''))

describe('P-23 User Management', () => {
  it('is a Port Admin page', () => {
    const route = routes.find((r) => r.name === 'users')
    expect(route.meta).toMatchObject({ pageId: 'P-23', roles: [ROLES.PORT_GM] })
  })

  it('sends only the filters that are set', () => {
    expect(userParams({ q: ' ', status: '', page: 1 })).toEqual({ page: 1, per_page: 25 })
    expect(userParams({ q: 'nadia', status: 'inactive', page: 2 })).toEqual({
      page: 2,
      per_page: 25,
      q: 'nadia',
      is_active: 0,
    })
  })

  it('lists the users by name with role, terminal and status', async () => {
    const { wrapper: w } = await mountAt('/admin/users')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(5))
    expect(rows(w)[0].text()).toContain('Former Staff')
    expect(rows(w)[0].text()).toContain(en.status.INACTIVE)
    const terminalAdmin = () => rows(w).find((r) => r.text().includes('terminal.admin'))
    expect(terminalAdmin().text()).toContain(en.roles.TERMINAL_ADMIN)
    await vi.waitFor(() => expect(terminalAdmin().text()).toContain('CT-A'))
    expect(w.text()).toContain('5 users')
  })

  it('offers Deactivate on active users and Activate on inactive ones', async () => {
    const { wrapper: w } = await mountAt('/admin/users')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(5))
    const former = rows(w).find((r) => r.text().includes('former.staff'))
    // The row keeps an invisible placeholder so the buttons line up, but no real button.
    expect(former.findAll('button').some((b) => b.text() === en.users.table.deactivate)).toBe(false)
    const staff = rows(w).find((r) => r.text().includes('port.staff'))
    expect(staff.text()).toContain(en.users.table.deactivate)
  })

  it('filters by account status', async () => {
    const { wrapper: w } = await mountAt('/admin/users')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(5))
    await choose(w, '#users-status', 'inactive')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(1))
    expect(rows(w)[0].text()).toContain('former.staff')
  })

  it('filters by role in the browser, over every page of users', async () => {
    const pages = []
    server.use(
      mswHttp.get('*/users', ({ request }) => {
        pages.push(Object.fromEntries(new URL(request.url).searchParams))
      }),
    )
    const { wrapper: w } = await mountAt('/admin/users')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(5))
    pages.length = 0
    await choose(w, '#users-role', ROLES.TERMINAL_ADMIN)
    await vi.waitFor(() => expect(rows(w)).toHaveLength(1))
    expect(rows(w)[0].text()).toContain('terminal.admin')
    expect(w.text()).toContain('1 user')
    expect(pages.at(-1)).toMatchObject({ page: '1', per_page: '100' })
    expect(pages.at(-1)).not.toHaveProperty('role')
  })

  it('filters by terminal in the browser, alone and with a role', async () => {
    db.users.push({ ...db.users[2], id: 6, username: 'terminal.b', name: 'B', terminal_ids: [2] })
    const pages = []
    server.use(
      mswHttp.get('*/users', ({ request }) => {
        pages.push(Object.fromEntries(new URL(request.url).searchParams))
      }),
    )
    const { wrapper: w } = await mountAt('/admin/users')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(6))
    await vi.waitFor(() => expect(hasOption(w, '#users-terminal', '1')).toBe(true))
    pages.length = 0
    await choose(w, '#users-terminal', '1')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(1))
    expect(rows(w)[0].text()).toContain('terminal.admin')
    expect(pages.at(-1)).not.toHaveProperty('terminal_id')
    await choose(w, '#users-role', ROLES.PORT_STAFF)
    await vi.waitFor(() => expect(w.text()).toContain(en.users.empty.filteredTitle))
    await choose(w, '#users-role', '')
    await choose(w, '#users-terminal', '2')
    await vi.waitFor(() => expect(rows(w)[0]?.text()).toContain('terminal.b'))
    expect(rows(w)).toHaveLength(1)
  })

  it('keeps the users of a terminal', () => {
    const list = [
      { id: 1, active_role: { role: 'TERMINAL_ADMIN', terminal_id: 1 } },
      { id: 2, active_role: { role: 'TERMINAL_OFFICER', terminal_id: 2 } },
      { id: 3, active_role: { role: 'PORT_STAFF', terminal_id: null } },
      { id: 4, active_role: null },
    ]
    expect(withTerminal(list, '1').map((u) => u.id)).toEqual([1])
    expect(inBrowser(list, { role: 'TERMINAL_OFFICER', terminal: '2' }).map((u) => u.id)).toEqual([
      2,
    ])
    expect(inBrowser(list, { role: '', terminal: '' })).toHaveLength(4)
  })

  it('loads users 100 at a time until it has them all', async () => {
    const make = (n) => ({ id: n, active_role: { role: n % 2 ? 'PORT_STAFF' : 'MARINE_PILOT' } })
    const asked = []
    server.use(
      mswHttp.get('*/users', ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page'))
        asked.push(page)
        const ids = Array.from({ length: page === 3 ? 30 : 100 }, (_, i) => (page - 1) * 100 + i)
        return Response.json({ data: ids.map(make), meta: { page, per_page: 100, total: 230 } })
      }),
    )
    const rowsAll = await listAllUsers({ q: '', status: '' })
    expect(asked).toEqual([1, 2, 3])
    expect(rowsAll).toHaveLength(230)
    expect(withRole(rowsAll, 'PORT_STAFF')).toHaveLength(115)
  })

  it('offers to clear the filters when nothing matches', async () => {
    const { wrapper: w } = await mountAt('/admin/users')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(5))
    await w.find('input[type="search"]').setValue('nobody')
    await vi.waitFor(() => expect(w.text()).toContain(en.users.empty.filteredTitle), {
      timeout: 2000,
    })
    await w
      .findAll('button')
      .find((b) => b.text() === en.users.empty.clear)
      .trigger('click')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(5), { timeout: 2000 })
  })

  it('deactivates a user after the confirmation', async () => {
    const { wrapper: w } = await mountAt('/admin/users')
    await vi.waitFor(() => expect(rows(w)).toHaveLength(5))
    const staff = rows(w).find((r) => r.text().includes('port.staff'))
    await staff.findAll('button').at(-1).trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.users.deactivate.title))
    bodyButton(en.users.deactivate.confirm, { last: true }).click()
    await vi.waitFor(() =>
      expect(db.users.find((u) => u.username === 'port.staff').active).toBe(false),
    )
    await vi.waitFor(() => {
      const row = rows(w).find((r) => r.text().includes('port.staff'))
      expect(row.text()).toContain(en.status.INACTIVE)
    })
  })

  it('explains why the last active Port Admin cannot be deactivated', async () => {
    db.users.find((u) => u.username === 'port.staff').role = 'PORT_GM'
    db.users.find((u) => u.username === 'port.staff').active = false
    const { wrapper: w } = await mountAt('/admin/users', { as: 'port.staff' })
    await vi.waitFor(() => expect(rows(w)).toHaveLength(5))
    const gm = rows(w).find((r) => r.text().includes('port.gm'))
    await gm.findAll('button').at(-1).trigger('click')
    await vi.waitFor(() => expect(document.body.textContent).toContain(en.users.deactivate.title))
    bodyButton(en.users.deactivate.confirm, { last: true }).click()
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(en.users.deactivate.refusedTitle),
    )
    expect(db.users.find((u) => u.username === 'port.gm').active).toBe(true)
  })

  it('shows an error with a retry', async () => {
    server.use(mswHttp.get('*/api/v1/users', () => problem(503, 'SERVICE_UNAVAILABLE')))
    const { wrapper: w } = await mountAt('/admin/users')
    await vi.waitFor(() => expect(w.text()).toContain(en.users.error), { timeout: 4000 })
    expect(w.text()).toContain(en.states.retry)
  })
})
