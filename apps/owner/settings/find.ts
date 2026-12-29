/** Finding a dish by any part of its name, whatever its accents and capitals. Pure. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** Names that begin with what was typed come first, then those with a word that does, then the rest. */
export function found<D extends { name: string }>(dishes: readonly D[], query: string): D[] {
  const wanted = plain(query)
  if (!wanted) return [...dishes]
  const rank = (name: string) =>
    name.startsWith(wanted) ? 0 : name.includes(` ${wanted}`) ? 1 : name.includes(wanted) ? 2 : 3
  return dishes
    .map((dish) => ({ dish, at: rank(plain(dish.name)) }))
    .filter(({ at }) => at < 3)
    .sort((a, b) => a.at - b.at)
    .map(({ dish }) => dish)
}
