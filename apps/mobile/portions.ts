/**
 * Reads what a person typed into the servings field. This only tidies input: the
 * server validates it again and is the only place ingredient amounts are calculated.
 */
export type Portions = { value: string; adjusted: boolean }

// Mirrors validPortions in packages/calculation: whole servings, or half batches.
const limits = { servings: { min: 1, max: 24, step: 1 }, batches: { min: 0.5, max: 8, step: 0.5 } }

export function portionRange(servings: number | null) {
  return servings === null ? limits.batches : limits.servings
}

export function readPortions(text: string, servings: number | null): Portions | null {
  const plain = text
    .trim()
    .replace(',', '.')
    .replace(/(\d?)\s*½/, (_, digit: string) => `${digit || '0'}.5`)
  const found = /^(\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})(?:\s*\p{L}[\p{L}\s]*)?$/u.exec(plain)
  if (!found?.[1]) return null
  const typed = Number(found[1])
  const { min, max, step } = portionRange(servings)
  const value = Math.min(max, Math.max(min, Math.round(typed / step) * step))
  return { value: String(value), adjusted: value !== typed }
}
