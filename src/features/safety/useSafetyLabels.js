import { useI18n } from 'vue-i18n'

// Readable text for P-59: type names, values with their unit and comparator, scope and dates.
export function useSafetyLabels() {
  const { t, te, locale } = useI18n()

  // The seeded types have labels; a type added later shows its description, then its code.
  const typeName = (type) => {
    if (!type) return '—'
    const key = `safety.types.${type.code}`
    return te(key) ? t(key) : type.description || type.code
  }

  const unit = (code) => (te(`safety.units.${code}`) ? t(`safety.units.${code}`) : code)

  const number = (value) =>
    new Intl.NumberFormat(locale.value === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      maximumFractionDigits: 3,
    }).format(Number(value))

  // "At most 25 kn" / "At least 1.5 m".
  const value = (row, type = row?.constraint_type) => {
    if (!type) return number(row.value)
    return t(`safety.comparators.${type.comparator}`, {
      value: `${number(row.value)} ${unit(type.unit)}`,
    })
  }

  // Where the constraint applies: port-wide, or a terminal and maybe one of its berths, narrowed
  // by IMDG class, equipment category and vessel type when they are set.
  const scope = (row, { terminals = [], berths = [], categories = [] } = {}) => {
    const terminal = terminals.find((x) => x.id === row.terminal_id)
    const berth = berths.find((x) => x.id === row.berth_id)
    const category = categories.find((x) => x.id === row.equipment_category_id)
    const place =
      row.terminal_id == null
        ? t('safety.scope.portWide')
        : row.berth_id != null
          ? t('safety.scope.berth', {
              berth: berth?.code ?? `#${row.berth_id}`,
              terminal: terminal?.name ?? `#${row.terminal_id}`,
            })
          : (terminal?.name ?? t('safety.scope.terminalNumber', { id: row.terminal_id }))
    const extra = []
    if (row.imdg_class) extra.push(t('safety.scope.imdg', { code: row.imdg_class }))
    if (row.equipment_category_id != null)
      extra.push(
        category?.name ?? t('safety.scope.equipmentNumber', { id: row.equipment_category_id }),
      )
    if (row.vessel_type_id != null)
      extra.push(t('safety.scope.vesselType', { id: row.vessel_type_id }))
    return { place, extra }
  }

  // In the browser's time zone until the port-time helper (DEC-45) exists.
  function dateTime(iso) {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d)
  }

  function date(iso) {
    if (!iso) return ''
    const d = new Date(`${iso}T00:00:00`)
    if (Number.isNaN(d.getTime())) return iso
    return new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d)
  }

  return { typeName, unit, number, value, scope, dateTime, date }
}
