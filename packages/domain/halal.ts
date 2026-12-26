/**
 * Which recipes can be cooked halal, from what is written about each ingredient in
 * content/halal.json. A recipe qualifies only when every ingredient is listed there and none is
 * forbidden: an ingredient nobody has looked at takes the mark away rather than leaving it.
 */
export const HALAL = ['fine', 'certified', 'label', 'differs', 'never'] as const
export type Halal = (typeof HALAL)[number]
/** What a cook still has to see to, by ingredient. */
export type Buying = {
  /** Meat and what is made from it: halal only when the animal was. */
  certified: string[]
  /** Bought ready made, so alcohol or gelatin may be in it. */
  label: string[]
  /** Allowed by most schools of law and not by all. */
  differs: string[]
}
export function halalOf(ingredients: readonly string[], known: Record<string, Halal>): Buying | null {
  const found = [...new Set(ingredients)].map((id) => [id, known[id] ?? 'never'] as const)
  if (!found.length || found.some(([, status]) => status === 'never')) return null
  const those = (wanted: Halal) => found.flatMap(([id, status]) => (status === wanted ? [id] : []))
  return { certified: those('certified'), label: those('label'), differs: those('differs') }
}
