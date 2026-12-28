/**
 * Where the planner is kept: on this device and nowhere else. The copy in iCloud does not know
 * it (shell/cloud.ts), and "Erase my data" takes it away.
 */
import { forget, preference, stored } from '../ui.ts'
import { type Dated, planned, readWeek } from './days.ts'

const KEY = 'kucino-week'
/** The week of a signed-in person as the server last had it (sync.ts). It goes when the week goes. */
export const BASE = 'kucino-week-base'
/** What storage would not take: it is full, or closed. The plan then lasts as long as the page. */
let held: string | null = null
const watching = new Set<() => void>()
const tell = () => {
  for (const change of watching) change()
}

export const theWeek = (today = new Date()): Dated => readWeek(held ?? stored(KEY), today)
export function keepWeek(week: Dated) {
  const raw = planned(week) ? JSON.stringify(week) : null
  if (raw === null) forget(KEY)
  else preference(KEY, raw)
  held = stored(KEY) === raw ? null : (raw ?? '')
  tell()
}
/** Called for every change, also one made in another tab. Returns what ends it. */
export function onWeek(change: () => void) {
  const elsewhere = ({ key }: StorageEvent) => {
    if (key !== KEY && key !== null) return
    held = null
    change()
  }
  watching.add(change)
  window.addEventListener('storage', elsewhere)
  return () => {
    watching.delete(change)
    window.removeEventListener('storage', elsewhere)
  }
}
export function forgetWeek() {
  held = null
  forget(KEY)
  forget(BASE)
}
