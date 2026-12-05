import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { fieldChanges, humanize, recordName } from './audit'

// Readable text for audit rows: entity, action, time and a one-line summary.
// `names` (optional) maps "users:4" to a name, for records the row itself doesn't name.
export function useAuditLabels({ names } = {}) {
  const { t, te, locale } = useI18n()

  const entityType = (type) =>
    te(`audit.entities.${type}`) ? t(`audit.entities.${type}`) : humanize(type)
  // "User · Ahmed Ali" when the record's name is known, otherwise "User #4".
  function entity(entry) {
    const type = entityType(entry.entity_type)
    if (entry.entity_id == null) return type
    const name = toValue(names)?.get(`${entry.entity_type}:${entry.entity_id}`) ?? recordName(entry)
    return name ? `${type} · ${name}` : `${type} #${entry.entity_id}`
  }
  // Column names of the changed record, translated where known.
  const field = (name) => (te(`audit.fields.${name}`) ? t(`audit.fields.${name}`) : humanize(name))
  // Stored values: yes/no for flags, known statuses and roles by their labels.
  function value(text) {
    if (text === 'true' || text === 'false') return t(`audit.values.${text}`)
    if (te(`status.${text}`)) return t(`status.${text}`)
    if (te(`roles.${text}`)) return t(`roles.${text}`)
    return text
  }
  // A refusal's reason code ("invalid_credentials") as a sentence.
  function reason(state) {
    for (const raw of [state?.reason, state?.code]) {
      const code = typeof raw === 'string' ? raw.toLowerCase() : ''
      if (code && te(`audit.reasons.${code}`)) return t(`audit.reasons.${code}`)
    }
    return state?.reason ?? state?.code ?? t('audit.summary.rejected')
  }
  const action = (code) =>
    te(`audit.actions.${code}`) ? t(`audit.actions.${code}`) : humanize(code.toLowerCase())
  const actor = (entry) => entry.actor?.name ?? t('audit.system')

  // Audit times are shown in UTC, as in Figma ("Time (UTC)").
  function time(iso, { year = false } = {}) {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return iso
    return new Intl.DateTimeFormat(locale.value === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      ...(year ? { year: 'numeric' } : {}),
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'UTC',
    }).format(date)
  }

  // One line for the table: the refusal reason, or the first changed field and how many more.
  function summary(entry) {
    if (entry.action === 'REJECTED_ATTEMPT') return reason(entry.after_state)
    const changes = fieldChanges(entry)
    if (!changes.length) return '—'
    if (entry.action === 'CREATE' || entry.action === 'DELETE') {
      return t('audit.summary.fields', changes.length)
    }
    const [first, ...rest] = changes
    const line = `${field(first.field)}: ${value(first.before)} → ${value(first.after)}`
    return rest.length ? t('audit.summary.more', { change: line, count: rest.length }) : line
  }

  return { entityType, entity, field, value, action, actor, time, summary }
}
