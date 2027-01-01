import { createRouter, createWebHistory } from 'vue-router'
import { ROLES } from '@/app/roles'
import { applyTheme } from '@/composables/useTheme'
import { useSessionStore } from '@/stores/session'
import { createAuthGuard } from './guard'

// Each feature exports its own routes; meta.pageId links a route to the Screens spec (P-xx).
// Pages need a signed-in web user unless meta.public; meta.roles narrows them further (FE-021).
// meta.layout 'app' opens the page inside the app shell (FE-020) with meta.titleKey as its title.
export const routes = [
  {
    path: '/',
    name: 'landing',
    meta: { ownHeader: true, public: true },
    component: () => import('@/app/pages/LandingPage.vue'),
  },
  {
    path: '/login',
    name: 'login',
    meta: { ownHeader: true, pageId: 'P-16', public: true },
    component: () => import('@/features/auth/PortLoginPage.vue'),
  },
  {
    path: '/home',
    name: 'home',
    meta: { layout: 'app', pageId: 'P-17', titleKey: 'nav.home' },
    component: () => import('@/features/home/HomePage.vue'),
  },
  {
    path: '/admin/audit',
    name: 'audit',
    meta: { layout: 'app', pageId: 'P-29', titleKey: 'audit.title', roles: [ROLES.PORT_GM] },
    component: () => import('@/features/audit/AuditPage.vue'),
  },
  {
    path: '/admin/users',
    name: 'users',
    meta: { layout: 'app', pageId: 'P-23', titleKey: 'users.title', roles: [ROLES.PORT_GM] },
    component: () => import('@/features/users/UsersPage.vue'),
  },
  {
    path: '/admin/users/new',
    name: 'user-new',
    meta: {
      layout: 'app',
      pageId: 'P-24',
      titleKey: 'users.details.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/users/UserDetailsPage.vue'),
  },
  {
    path: '/admin/users/:id(\\d+)',
    name: 'user-details',
    meta: {
      layout: 'app',
      pageId: 'P-24',
      titleKey: 'users.details.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/users/UserDetailsPage.vue'),
  },
  {
    path: '/admin/users/:id(\\d+)/devices',
    name: 'user-devices',
    meta: {
      layout: 'app',
      pageId: 'P-25',
      titleKey: 'devices.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/devices/DevicesPage.vue'),
  },
  {
    path: '/admin/port-profile',
    name: 'port-profile',
    meta: {
      layout: 'app',
      pageId: 'P-26',
      titleKey: 'portProfile.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/port-profile/PortProfilePage.vue'),
  },
  {
    path: '/admin/terminals',
    name: 'terminals',
    meta: {
      layout: 'app',
      pageId: 'P-27',
      titleKey: 'terminals.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/terminals/TerminalsPage.vue'),
  },
  {
    path: '/admin/terminals/new',
    name: 'terminal-new',
    meta: {
      layout: 'app',
      pageId: 'P-27',
      titleKey: 'terminals.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/terminals/TerminalFormPage.vue'),
  },
  {
    path: '/admin/terminals/:id(\\d+)',
    name: 'terminal-edit',
    meta: {
      layout: 'app',
      pageId: 'P-27',
      titleKey: 'terminals.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/terminals/TerminalFormPage.vue'),
  },
  {
    path: '/admin/berths',
    name: 'berths',
    meta: {
      layout: 'app',
      pageId: 'P-28',
      titleKey: 'berths.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/berths/BerthsPage.vue'),
  },
  {
    path: '/admin/berths/new',
    name: 'berth-new',
    meta: {
      layout: 'app',
      pageId: 'P-28',
      titleKey: 'berths.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/berths/BerthFormPage.vue'),
  },
  {
    path: '/admin/berths/:id(\\d+)',
    name: 'berth-edit',
    meta: {
      layout: 'app',
      pageId: 'P-28',
      titleKey: 'berths.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/berths/BerthFormPage.vue'),
  },
  {
    path: '/admin/settings',
    name: 'settings',
    meta: {
      layout: 'app',
      pageId: 'P-62',
      titleKey: 'settings.title',
      roles: [ROLES.PORT_GM],
    },
    component: () => import('@/features/settings/SettingsPage.vue'),
  },
  {
    path: '/pilotage/roster',
    name: 'pilot-roster',
    meta: {
      layout: 'app',
      pageId: 'P-43',
      titleKey: 'pilots.title',
      roles: [ROLES.PILOTAGE_MANAGER, ROLES.PILOTAGE_OFFICER],
    },
    component: () => import('@/features/pilots/PilotRosterPage.vue'),
  },
  {
    path: '/berthing/requests',
    name: 'berthing-requests',
    meta: {
      layout: 'app',
      pageId: 'P-34',
      titleKey: 'requests.title',
      roles: [ROLES.PORT_STAFF],
    },
    component: () => import('@/features/berthing/RequestsPage.vue'),
  },
  {
    path: '/berthing/requests/new',
    name: 'berthing-request-new',
    meta: {
      layout: 'app',
      pageId: 'P-35',
      titleKey: 'requestForm.newTitle',
      roles: [ROLES.PORT_STAFF],
    },
    component: () => import('@/features/berthing/RequestFormPage.vue'),
  },
  {
    path: '/berthing/requests/:id(\\d+)/edit',
    name: 'berthing-request-edit',
    meta: {
      layout: 'app',
      pageId: 'P-35',
      titleKey: 'requestForm.editTitle',
      roles: [ROLES.PORT_STAFF],
    },
    component: () => import('@/features/berthing/RequestFormPage.vue'),
  },
  {
    path: '/berthing/requests/:id(\\d+)',
    name: 'berthing-request',
    meta: {
      layout: 'app',
      pageId: 'P-36',
      titleKey: 'requestDetails.title',
      roles: [ROLES.PORT_STAFF],
    },
    component: () => import('@/features/berthing/RequestDetailsPage.vue'),
  },
  {
    path: '/berthing/requests/:id(\\d+)/entry-window',
    name: 'berthing-entry-window',
    meta: {
      layout: 'app',
      pageId: 'P-37',
      titleKey: 'entryWindow.title',
      roles: [ROLES.PORT_STAFF],
    },
    component: () => import('@/features/berthing/EntryWindowPage.vue'),
  },
  {
    path: '/berthing/requests/:id(\\d+)/recommendation',
    name: 'berthing-recommendation',
    meta: {
      layout: 'app',
      pageId: 'P-38',
      titleKey: 'recommendation.title',
      roles: [ROLES.PORT_STAFF],
    },
    component: () => import('@/features/berthing/RecommendationPage.vue'),
  },
  {
    path: '/berthing/baplie',
    name: 'baplie-files',
    meta: {
      layout: 'app',
      pageId: 'P-31',
      titleKey: 'baplie.title',
      roles: [ROLES.PORT_STAFF],
    },
    component: () => import('@/features/berthing/BaplieFilesPage.vue'),
  },
  {
    path: '/berthing/vessels',
    name: 'vessel-cargo',
    meta: {
      layout: 'app',
      pageId: 'P-33',
      titleKey: 'vesselCargo.title',
      roles: [ROLES.PORT_STAFF],
    },
    component: () => import('@/features/berthing/VesselCargoPage.vue'),
  },
  {
    path: '/plans',
    name: 'plans',
    meta: {
      layout: 'app',
      pageId: 'P-39',
      titleKey: 'plans.title',
      roles: [ROLES.PORT_STAFF, ROLES.PORT_GM, ROLES.TERMINAL_ADMIN, ROLES.TERMINAL_OFFICER],
    },
    component: () => import('@/features/plans/PlansPage.vue'),
  },
  {
    path: '/tugs/fleet',
    name: 'tug-fleet',
    meta: {
      layout: 'app',
      pageId: 'P-45',
      titleKey: 'tugs.title',
      roles: [ROLES.TUG_MANAGER, ROLES.TUG_OFFICER],
    },
    component: () => import('@/features/tugs/TugFleetPage.vue'),
  },
  {
    path: '/tugs/masters',
    name: 'tug-masters',
    meta: {
      layout: 'app',
      pageId: 'P-46',
      titleKey: 'tugMasters.title',
      roles: [ROLES.TUG_MANAGER, ROLES.TUG_OFFICER],
    },
    component: () => import('@/features/tugs/TugMastersPage.vue'),
  },
  {
    path: '/terminal/equipment',
    name: 'terminal-equipment',
    meta: {
      layout: 'app',
      pageId: 'P-48',
      titleKey: 'equipment.title',
      roles: [ROLES.TERMINAL_ADMIN],
    },
    component: () => import('@/features/terminal/EquipmentPage.vue'),
  },
  {
    path: '/terminal/yard',
    name: 'terminal-yard',
    meta: {
      layout: 'app',
      pageId: 'P-49',
      titleKey: 'yard.title',
      roles: [ROLES.TERMINAL_ADMIN],
    },
    component: () => import('@/features/terminal/YardPage.vue'),
  },
  {
    path: '/safety/constraints',
    name: 'safety-constraints',
    meta: {
      layout: 'app',
      pageId: 'P-59',
      titleKey: 'safety.title',
      roles: [ROLES.MARINE_SAFETY_OFFICER],
    },
    component: () => import('@/features/safety/SafetyConstraintsPage.vue'),
  },
  {
    path: '/change-password',
    name: 'change-password',
    meta: { ownHeader: true, pageId: 'P-16' },
    component: () => import('@/features/auth/ChangePasswordPage.vue'),
  },
  {
    path: '/access-denied',
    name: 'access-denied',
    meta: { pageId: 'P-20' },
    component: () => import('@/features/auth/AccessDeniedPage.vue'),
  },
  {
    path: '/error',
    name: 'error',
    meta: { public: true },
    component: () => import('@/app/pages/ErrorPage.vue'),
  },
  // Dev builds only: preview of the shared loading, empty and error states.
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/states',
          name: 'dev-states',
          meta: { public: true },
          component: () => import('@/app/pages/StatesPreviewPage.vue'),
        },
      ]
    : []),
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    meta: { public: true },
    component: () => import('@/app/pages/NotFoundPage.vue'),
  },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  // Links like /#how land on their section, below the fixed landing navigation.
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    if (to.hash) return { el: to.hash, top: 72 }
    return { top: 0 }
  },
})

router.beforeEach(createAuthGuard(() => useSessionStore()))

// Every page shows the visitor's chosen look, light or dark.
router.afterEach(() => applyTheme())

// A page that fails to load (for example after a new deploy) shows the error page.
router.onError((error, to) => {
  console.error(error)
  if (to?.name !== 'error') router.replace({ name: 'error' })
})
