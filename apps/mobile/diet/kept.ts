/** How this person eats, as they answered it. Pure, so it can be tested without a browser. */
import { type Diet, isDiet } from '../../../packages/domain/diet.ts'
import { isRecord } from '../plan/checks.ts'

export type Answers = {
  eat: Diet
  /** Countries whose dishes come first. None means no order of their own. */
  countries: string[]
}
export const anything = (): Answers => ({ eat: 'any', countries: [] })
/** Reads what was kept. Nothing readable means the questions were never answered. */
export function answersFrom(raw: string | null): Answers | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    if (!isRecord(value) || !isDiet(value.eat)) return null
    const named = Array.isArray(value.countries) ? value.countries : []
    const countries = named.filter((one): one is string => typeof one === 'string' && /^[A-Z]{2}$/.test(one))
    return { eat: value.eat, countries: [...new Set(countries)] }
  } catch {
    return null
  }
}
/** Dishes from the chosen countries first. Within both parts the order stays as it was. */
export function lovedFirst<Dish>(
  dishes: readonly Dish[],
  loved: readonly string[],
  from: (dish: Dish) => readonly string[],
) {
  if (!loved.length) return [...dishes]
  const is = (dish: Dish) => from(dish).some((country) => loved.includes(country))
  return [...dishes.filter(is), ...dishes.filter((dish) => !is(dish))]
}
/** Dishes that carry a warning for this person go after all the others, each part in its own order. */
export function clearFirst<Dish>(dishes: readonly Dish[], caution: (dish: Dish) => unknown) {
  const marked = new Set(dishes.filter(caution))
  return [...dishes.filter((dish) => !marked.has(dish)), ...dishes.filter((dish) => marked.has(dish))]
}
