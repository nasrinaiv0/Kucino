import type { Part, Settings } from '../../../packages/contracts/settings.ts'
import type { Standing } from '../../../packages/domain/standing.ts'
import { StoreError } from '../storage/errors.ts'

/**
 * The owner's settings, applied by the server itself: a page that does not follow them gets no
 * further than one that does. The page hides what is off; this is what holds.
 */

/** The part of the app a request belongs to, where the server has a hand in that part at all. */
export function partOf(path: string): Part | null {
  if (path === '/v1/plans/generate') return 'chat'
  if (path === '/v1/plans/week' || path === '/v1/me/week') return 'planner'
  if (path === '/v1/popular' || path === '/v1/me/bookmarks' || path.startsWith('/v1/me/bookmarks/'))
    return 'hearts'
  return null
}
/**
 * A part that is off answers as unavailable. The two lists a page reads when it opens are empty
 * instead (`quiet`): a page from before the part was switched off must still open.
 */
export function partOff(
  settings: Settings,
  method: string | undefined,
  path: string,
): 'off' | 'quiet' | null {
  const part = partOf(path)
  if (!part || settings.parts[part]) return null
  return method === 'GET' && part === 'hearts' ? 'quiet' : 'off'
}
export const hidden = (settings: Settings, id: string) => settings.dishes.hidden.includes(id)
/** A hidden dish is not there, for anybody. */
export function shown<T extends { id: string }>(settings: Settings, dishes: readonly T[]): T[] {
  return dishes.filter(({ id }) => !hidden(settings, id))
}
export const forPlan = (settings: Settings, id: string) => settings.dishes.premium.includes(id)
/** The dish a request for a recipe is about. */
export function dishOf(path: string): string | null {
  const [, , group, id] = path.split('/')
  return (group === 'recipes' || group === 'menu') && id ? id : null
}

export const planNeeded = () => new StoreError(403, 'plan_needed')
/** Before something new is kept: the free days are over and there is no plan. Cooking is never stopped by this. */
export function mayKeep(held: Standing | null) {
  if (held?.go === 'plan') throw planNeeded()
}
/** One more heart, for somebody who holds `have` already. A heart given twice is no new heart. */
export function mayHeart(held: Standing | null, have: readonly string[], recipeId: string) {
  mayKeep(held)
  const most = held?.limits?.hearts ?? null
  if (most !== null && have.length >= most && !have.includes(recipeId)) throw new StoreError(422, 'too_many')
}
/** A week of so many days. Days that were planned before stay, however many: only a new day counts. */
export function mayPlan(held: Standing | null, before: readonly string[], after: readonly string[]) {
  const more = after.some((day) => !before.includes(day))
  // Without a plan after the free days, a week may still be made shorter or emptied.
  if (more) mayKeep(held)
  const most = held?.limits?.days ?? null
  if (most !== null && after.length > most && more) throw new StoreError(422, 'too_many')
}
