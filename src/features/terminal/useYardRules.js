// Text for a zone's rules (its detail) and plain numbers, in the current language.
import { useI18n } from 'vue-i18n'
import { OOG_LIMITS } from './yard'

export function useYardRules() {
  const { t, locale } = useI18n()
  const number = (value) => new Intl.NumberFormat(locale.value).format(Number(value))

  function rulesOf(zone) {
    const d = zone.detail ?? {}
    if (zone.zone_detail === 'REEFER') {
      const plugs = t('yard.rules.plugs', { count: number(d.total_power_plugs ?? 0) })
      // The power type is free text: isolate it so its direction doesn't mix with ours.
      return d.power_type ? `${plugs} · \u2068${d.power_type}\u2069` : plugs
    }
    if (zone.zone_detail === 'DANGEROUS_GOODS')
      return t('yard.rules.imdg', { classes: (d.imdg_classes ?? []).join(', ') })
    if (zone.zone_detail === 'OOG') {
      const parts = OOG_LIMITS.filter(([field]) => d[field] != null).map(([field]) =>
        t(`yard.rules.${field}`, { value: number(d[field]) }),
      )
      return parts.length ? parts.join(' · ') : t('yard.rules.noLimits')
    }
    return '—'
  }

  return { rulesOf, number }
}
