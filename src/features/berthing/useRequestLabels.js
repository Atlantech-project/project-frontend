import { useI18n } from 'vue-i18n'

// Dates for the berthing pages, in UTC as in Figma ("times in UTC"): "12 Dec 2026" and "10:25".
export function useRequestLabels() {
  const { locale } = useI18n()
  const format = (iso, options) => {
    const date = new Date(iso)
    if (!iso || Number.isNaN(date.getTime())) return '—'
    return new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      ...options,
      timeZone: 'UTC',
    }).format(date)
  }
  const day = (iso) => format(iso, { day: '2-digit', month: 'short', year: 'numeric' })
  const clock = (iso) => format(iso, { hour: '2-digit', minute: '2-digit', hour12: false })
  return { day, clock }
}
