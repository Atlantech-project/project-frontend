// Role and access matrix (FE-102): every role against every page. A page opens only for the roles
// it lists; field roles get "use the mobile app" (DEC-48); the menu offers the same pages the
// guard lets in.
import { describe, it, expect, vi } from 'vitest'
import { NAVIGATION, navigationFor } from '@/app/navigation'
import { FIELD_ROLES, ROLES, WEB_ROLES } from '@/app/roles'
import { createAuthGuard } from './guard'
import { routes } from './index'

const ALL_ROLES = Object.values(ROLES)

const flatten = (list, parent = '') =>
  list.flatMap((r) => {
    const path = r.path.startsWith('/') ? r.path : `${parent}/${r.path}`
    return [{ ...r, path }, ...flatten(r.children ?? [], path)]
  })

// Signed-in pages of the app, with the roles that may open them.
const pages = flatten(routes)
  .filter(
    (r) => r.name && !r.meta?.public && !['access-denied', 'change-password'].includes(r.name),
  )
  .map((r) => ({ name: r.name, path: r.path, pageId: r.meta?.pageId, roles: r.meta?.roles }))

function sessionAs(role) {
  return {
    user: { role, must_change_password: false },
    isSignedIn: true,
    role,
    mustChangePassword: false,
    restore: vi.fn(() => Promise.resolve()),
  }
}

async function visit(role, page) {
  const guard = createAuthGuard(() => sessionAs(role))
  const result = await guard({ name: page.name, meta: { roles: page.roles }, fullPath: page.path })
  if (result === true) return 'open'
  return result.query?.reason ?? 'redirect'
}

const expected = (role, page) =>
  FIELD_ROLES.includes(role)
    ? 'mobileOnly'
    : !page.roles || page.roles.includes(role)
      ? 'open'
      : 'permissions'

describe('role and access matrix', () => {
  it('covers the app pages', () => {
    expect(pages.length).toBeGreaterThan(20)
  })

  describe.each(pages.map((page) => [`${page.pageId ?? '—'} ${page.path}`, page]))(
    '%s',
    (_, page) => {
      it.each(ALL_ROLES)('%s', async (role) => {
        expect(await visit(role, page)).toBe(expected(role, page))
      })
    },
  )

  it('lists only real roles on pages', () => {
    for (const page of pages) for (const role of page.roles ?? []) expect(ALL_ROLES).toContain(role)
  })

  it('keeps field roles out of every page', async () => {
    for (const role of FIELD_ROLES) {
      expect(navigationFor(role)).toEqual([])
      for (const page of pages) expect(await visit(role, page)).toBe('mobileOnly')
    }
  })

  it('gives every web role a home page and a menu', async () => {
    const home = pages.find((p) => p.name === 'home')
    for (const role of WEB_ROLES) {
      expect(await visit(role, home)).toBe('open')
      expect(navigationFor(role).length, role).toBeGreaterThan(0)
    }
  })

  // A menu link the guard refuses would end on P-20; a page with no menu link for a role that may
  // open it is fine (detail pages open from their list).
  it('never shows a menu link to a page the role cannot open', async () => {
    for (const role of WEB_ROLES) {
      for (const section of navigationFor(role)) {
        for (const item of section.items) {
          const page = pages.find((p) => p.path === item.path)
          if (!page) continue // the page is not built yet: its link is a placeholder
          expect(await visit(role, page), `${role} ${item.path}`).toBe('open')
        }
      }
    }
  })

  it('opens each built menu page to every role the menu offers it to', () => {
    for (const section of NAVIGATION) {
      for (const item of section.items) {
        const page = pages.find((p) => p.path === item.path)
        if (!page?.roles) continue
        const menu = [...item.roles, ...(item.readOnlyRoles ?? [])].sort()
        expect([...page.roles].sort(), item.path).toEqual(menu)
      }
    }
  })
})
