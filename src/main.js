import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import PrimeVue from 'primevue/config'

import App from './App.vue'
import { getConfig, loadConfig } from './app/config'
import { installLiveUpdates } from './app/liveUpdates'
import { createQueryClient } from './app/queryClient'
import { router } from './app/router'
import { redirectOnSignOut } from './app/router/guard'
import { i18n, setLocale, storedLocale } from './i18n'
import { installSessionHandling } from './stores/session'
import './styles/main.css'

const queryClient = createQueryClient()

const config = await loadConfig()
setLocale(storedLocale() ?? config.defaultLocale, { remember: false })

const pinia = createPinia()
// Signing out drops the previous user's cached data.
const session = installSessionHandling(pinia, {
  onSignedOut: () => {
    queryClient.clear()
    redirectOnSignOut(router)()
  },
})
// Live updates (CT-05): pages refresh themselves when the server says data changed.
installLiveUpdates({ session, queryClient, url: () => getConfig().eventsUrl })

createApp(App)
  .use(pinia)
  .use(router)
  .use(i18n)
  .use(VueQueryPlugin, { queryClient })
  // Unstyled: components get their look from the brand tokens via pass-through (FE-016).
  .use(PrimeVue, { unstyled: true })
  .mount('#app')
