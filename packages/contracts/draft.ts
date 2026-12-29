import type { Locale } from './cooking.ts'
import type { Health } from './health.ts'
import type { Held, Macro, Nutrition } from './nutrition.ts'
import type { Amount, Local } from './recipe.ts'

/**
 * What one serving holds: kcal, and grams for the rest. A book gives no sugar and no sodium (in
 * milligrams): they are here only where Kucino worked the serving out from the food tables.
 */
export type Stated = Record<'energy' | Macro | 'saturated' | 'fibre', number> &
  Partial<Record<'sugar' | 'sodium', number>>
export type Minutes =
  | { prep: number; cook: number; wait: number }
  /** A book that gives one time for everything. The wait is an estimate, told in words by `rest`. */
  | { total: number; wait: number }
/**
 * The recipe of a dish on one of the owner's menus (content/menu/recipes). It comes from the
 * owner's recipe book, or is written for Kucino after comparing published ones, and nobody has
 * cooked it yet. It has no 3D ingredients, cooking session or price, which a full Recipe has.
 */
export type Draft = {
  id: string
  about: Local
  drink: Local | null
  serves: number
  minutes: Minutes
  /** What else the time asks for: "Overnight soak". */
  rest?: Local
  /** The town, region or custom it comes from. */
  place?: Local
  /** How much one serving is: "80 g dry pasta per person". */
  portion?: Local
  nutrition?: Stated
  /** `also` is the same food measured another way: 2 onions, 300 g. */
  parts: {
    name: Local | null
    lines: { food: Local; amount: Amount | null; also?: Amount; how?: Local }[]
  }[]
  steps: { text: Local; minutes: number | null }[]
  safety: Local
  /** The owner's book it was taken from, word for word, and the page. */
  book?: { title: string; page: number }
  /** Pages whose amounts and method were compared, as a search showed them. */
  checked: { url: string; title: string }[]
  /** What its writer was not sure of, for whoever reviews it. Never sent to the app. */
  unsure: string
}
/** The same in one language, with the amounts worked out by the server. */
export type ServedDraft = Pick<Draft, 'id' | 'serves' | 'minutes'> & {
  portions: string
  locale: Locale
  about: string
  drink: string | null
  safety: string
  rest: string | null
  place: string | null
  portion: string | null
  /** The title of the owner's book it was taken from. */
  book: string | null
  /**
   * For one serving, however many are cooked. `shares` is how much of the energy each brings, in
   * percent. `source` is the food tables it was worked out from, and null where the book says it.
   */
  nutrition: { amounts: Stated; shares: Record<Macro, number>; source: Nutrition['source'] | null } | null
  /** How healthy it is, from the recipe's own amounts. Null where that cannot be worked out. */
  health: Health | null
  parts: { name: string | null; lines: { food: string; how: string; measurement: string; held?: Held }[] }[]
  steps: { text: string; minutes: number | null }[]
}
