/**
 * What a person loves and has cooked, kept on this device too. There are no accounts, and the
 * hosted server forgets when it restarts, so its word alone would empty both lists. The form of
 * the loved dishes is that of the iCloud copy (shell/copy.ts). "Erase my data" takes both away.
 */
import type { Bookmark, History } from '../../packages/contracts/cooking.ts'
import type { Saves } from './shell/copy.ts'

/** Enough for a dish a day for a year. The oldest go first. */
const MEALS = 366

export type Matched = {
  /** The loved dishes to show. */
  loved: Bookmark[]
  /** Those the server has forgotten and is asked for again. */
  again: Bookmark[]
  saves: Saves
}
/** The person's own last word wins. A heart only the server knows is an older one, and is kept. */
export function match(saves: Saves, served: readonly Bookmark[]): Matched {
  const items = { ...saves.items }
  for (const { recipeId, version } of served) items[recipeId] ??= { version, at: 1, on: true }
  const loved = Object.entries(items).flatMap(([recipeId, { version, on }]) =>
    on ? [{ recipeId, version }] : [],
  )
  const known = (one: Bookmark) =>
    served.some(({ recipeId, version }) => recipeId === one.recipeId && version === one.version)
  return { loved, again: loved.filter((one) => !known(one)), saves: { ...saves, items } }
}
export const marked = (saves: Saves, id: string, version: string, on: boolean, at: number): Saves => ({
  ...saves,
  items: { ...saves.items, [id]: { version, at, on } },
})
export { readSaves, writeSaves } from './shell/copy.ts'

const isMeal = (value: unknown): value is History => {
  if (typeof value !== 'object' || value === null) return false
  const words = ['id', 'sessionId', 'recipeId', 'version', 'actualPortions']
  return (
    words.every((name) => {
      const word: unknown = Reflect.get(value, name)
      return typeof word === 'string' && word.length > 0 && word.length <= 64
    }) && Number.isSafeInteger(Reflect.get(value, 'completedAt'))
  )
}
export function readMeals(raw: string | null): History[] {
  try {
    const kept: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(kept) ? kept.filter(isMeal) : []
  } catch {
    return []
  }
}
/** Each meal once, the newest first. */
export function joinMeals(kept: readonly History[], served: readonly History[]): History[] {
  const meals = new Map([...kept, ...served].map((meal) => [meal.sessionId, meal]))
  return [...meals.values()].sort((a, b) => b.completedAt - a.completedAt).slice(0, MEALS)
}
