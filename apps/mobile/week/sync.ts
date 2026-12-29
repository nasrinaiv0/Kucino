/**
 * The week of a signed-in person, on every device. The planner on this device stays what the
 * pages read and write. This only carries changes to the server and back. Two devices may change
 * the same week: each change is one meal of one day, and both are kept.
 */
import type { Kitchen } from '../data.ts'
import { preference, stored } from '../ui.ts'
import { agree, type Shelf } from './agree.ts'
import { readWeek } from './days.ts'
import { BASE, keepWeek, onWeek, theWeek } from './store.ts'

const QUIET = 900
const shelf = (today: Date): Shelf => ({
  mine: () => theWeek(today),
  keep: keepWeek,
  base: () => readWeek(stored(BASE), today),
  settle: (week) => preference(BASE, JSON.stringify(week)),
})
/** Follows the week for as long as the app is open. */
export function followWeek(kitchen: Kitchen) {
  let timer = 0
  let busy: Promise<void> | null = null
  let again = false
  const round = () => {
    if (busy) {
      again = true
      return
    }
    if (kitchen.denied || kitchen.disconnected || !navigator.onLine) return
    const today = new Date()
    busy = agree(kitchen.keptWeek, shelf(today), today)
      .then((settled) => {
        again ||= !settled
      })
      // It stays on this device and is tried again after the next change, or when the app is looked at.
      .catch(() => {})
      .finally(() => {
        busy = null
        if (again) soon()
        again = false
      })
  }
  function soon() {
    clearTimeout(timer)
    timer = window.setTimeout(round, QUIET)
  }
  onWeek(soon)
  window.addEventListener('online', soon)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) soon()
  })
  round()
}
