// Plain helpers for AtlDateInput. Values travel as the strings the native inputs used, so the
// pages keep their logic: 'YYYY-MM-DD' (date), 'YYYY-MM-DDTHH:mm' (date and time), 'HH:mm' (time).
// Days are counted on the UTC calendar, so the browser's time zone never shifts a day.

const pad = (n) => String(n).padStart(2, '0')

export const dayKey = ({ y, m, d }) => `${y}-${pad(m + 1)}-${pad(d)}`

export function parseDay(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text ?? '')
  return match ? { y: +match[1], m: +match[2] - 1, d: +match[3] } : null
}

export function parseTime(text) {
  const match = /(?:^|T)(\d{2}):(\d{2})/.exec(text ?? '')
  return match ? { h: +match[1], min: +match[2] } : null
}

export const timeKey = ({ h, min }) => `${pad(h)}:${pad(min)}`

export function addDays({ y, m, d }, days) {
  const date = new Date(Date.UTC(y, m, d + days))
  return { y: date.getUTCFullYear(), m: date.getUTCMonth(), d: date.getUTCDate() }
}

export function addMonths({ y, m, d }, months) {
  const first = new Date(Date.UTC(y, m + months, 1))
  const year = first.getUTCFullYear()
  const month = first.getUTCMonth()
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return { y: year, m: month, d: Math.min(d, last) }
}

export const weekday = ({ y, m, d }) => new Date(Date.UTC(y, m, d)).getUTCDay()

// Six weeks from the week holding the 1st, starting on `weekStart` (0 Sunday, 1 Monday, 6 Saturday).
export function monthGrid({ y, m }, weekStart) {
  const first = { y, m, d: 1 }
  const back = (weekday(first) - weekStart + 7) % 7
  const start = addDays(first, -back)
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

export function today() {
  const now = new Date()
  return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() }
}

export function nowTime() {
  const now = new Date()
  return { h: now.getHours(), min: now.getMinutes() }
}

export const sameDay = (a, b) => !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d

// min / max may be either a day or a date and time; only the day part limits the calendar.
export function outOfRange(day, { min, max }) {
  const key = dayKey(day)
  return (!!min && key < min.slice(0, 10)) || (!!max && key > max.slice(0, 10))
}
