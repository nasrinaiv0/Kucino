/** What changed and what did not, for the pages and for the sentences of the log. Pure. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const [left, right] = [Object.entries(a), new Map(Object.entries(b))]
  return (
    left.length === right.size && left.every(([key, value]) => right.has(key) && same(value, right.get(key)))
  )
}
export const without = (list: readonly string[], id: string) => list.filter((one) => one !== id)
/** In the list or out of it. A new one goes to the end. */
export const toggled = (list: readonly string[], id: string) =>
  list.includes(id) ? without(list, id) : [...list, id]
/** One place earlier (-1) or later (1). At either end nothing moves. */
export function moved(list: readonly string[], id: string, by: -1 | 1) {
  const from = list.indexOf(id)
  const to = from + by
  const [other] = list.slice(to, to + 1)
  if (from < 0 || to < 0 || other === undefined) return [...list]
  return list.map((one, at) => (at === from ? other : at === to ? id : one))
}
/** How many came in and how many went out. */
export function difference(before: readonly string[], after: readonly string[]) {
  return {
    added: after.filter((id) => !before.includes(id)).length,
    taken: before.filter((id) => !after.includes(id)).length,
  }
}
