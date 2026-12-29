/** Days and times in plain English, in the time zone of whoever reads them. Pure. */
const DAY = 86_400_000
type Zone = { timeZone?: string }

const format = (date: Date, how: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', how).format(date)
/** "2026-12-29", the day it is there. */
export function dayOf(date: Date, { timeZone }: Zone = {}) {
  const part = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return part.format(date)
}
/** "29 January 2027" */
export const longDay = (date: Date, { timeZone }: Zone = {}) =>
  format(date, { timeZone, day: 'numeric', month: 'long', year: 'numeric' })
/** "29 Jan", and with its year when that is another one than now: "29 Jan 2027". */
export function shortDay(date: Date, now: Date, { timeZone }: Zone = {}) {
  const sameYear = dayOf(date, { timeZone }).slice(0, 4) === dayOf(now, { timeZone }).slice(0, 4)
  const how: Intl.DateTimeFormatOptions = { timeZone, day: 'numeric', month: 'short' }
  // The British short form of September has four letters. Every month has three here.
  return format(date, sameYear ? how : { ...how, year: 'numeric' }).replace('Sept', 'Sep')
}
/** "29 Dec, 10:12" */
export const moment = (date: Date, now: Date, zone: Zone = {}) =>
  `${shortDay(date, now, zone)}, ${format(date, { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`
/** "Today", "Yesterday", "3 days ago", then the day. */
export function ago(date: Date, now: Date, zone: Zone = {}) {
  const days = Math.round((Date.parse(dayOf(now, zone)) - Date.parse(dayOf(date, zone))) / DAY)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return days < 7 ? `${days} days ago` : shortDay(date, now, zone)
}
/** The last moment of a day on this device. */
export function endOfDay(date: Date) {
  const end = new Date(date)
  end.setHours(23, 59, 59, 999)
  return end
}
/** The same day so many months on. Where that month is shorter, its last day: 31 January and a month is 28 February. */
export function monthsOn(date: Date, months: number) {
  const next = new Date(date)
  next.setDate(1)
  next.setMonth(next.getMonth() + months)
  const last = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
  next.setDate(Math.min(date.getDate(), last))
  return next
}
/** A day from a date field ("2027-01-29") on this device. Nothing for what is no day. */
export function readDay(text: string) {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text) ?? []
  if (!year || !month || !day) return null
  const date = new Date(Number(year), Number(month) - 1, Number(day), 12)
  return date.getMonth() === Number(month) - 1 ? date : null
}
