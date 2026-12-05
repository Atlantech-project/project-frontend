import { createI18n } from 'vue-i18n'
import en from './en.json'
import ar from './ar.json'

export const SUPPORTED_LOCALES = ['en', 'ar']
const RTL_LOCALES = ['ar']

export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en, ar },
})

const KEY = 'atl-locale'

// The language the visitor last picked on this device, if any.
export function storedLocale() {
  try {
    const value = localStorage.getItem(KEY)
    return SUPPORTED_LOCALES.includes(value) ? value : null
  } catch {
    return null
  }
}

// Switch language and text direction together. A choice the visitor makes is remembered,
// so a refresh or a shared link keeps it; the startup default is not stored.
export function setLocale(locale, { remember = true } = {}) {
  i18n.global.locale.value = locale
  if (remember) {
    try {
      localStorage.setItem(KEY, locale)
    } catch {
      // Private mode or blocked storage: the choice lasts for this visit only.
    }
  }
  document.documentElement.lang = locale
  document.documentElement.dir = RTL_LOCALES.includes(locale) ? 'rtl' : 'ltr'
}
