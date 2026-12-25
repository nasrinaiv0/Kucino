import type { Ask } from '../shell/dock.ts'
import { type Places, planForm } from './form.ts'
import { keepWish, readWish } from './wish.ts'

const PLAN = '#/plan'
let carried: string | null = null
/** The line typed on another tab, once. */
export function take() {
  const text = carried
  carried = null
  return text
}
function go() {
  const leave = () => {
    location.hash = PLAN
  }
  // A sheet that is closing still holds its own step in the history; the planner comes after it.
  if (history.state?.sheet) window.addEventListener('popstate', leave, { once: true })
  else leave()
}
/** How the other tabs reach the planner: a typed line or the short form, then the planner's page. */
export const doorway = (places: Places): Ask => ({
  ask(text) {
    carried = text
    go()
  },
  more() {
    planForm(readWish(), places, (next) => {
      keepWish(next)
      go()
    })
  },
})
