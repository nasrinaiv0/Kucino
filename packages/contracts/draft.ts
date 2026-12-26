import type { Locale } from './cooking.ts'
import type { Amount, Local } from './recipe.ts'

/**
 * The recipe of a dish on one of the owner's menus (content/menu/recipes). It is written for
 * Kucino after comparing published ones, and nobody has cooked it yet. It has no 3D ingredients,
 * cooking session or price, which a full Recipe has.
 */
export type Draft = {
  id: string
  about: Local
  drink: Local
  serves: number
  minutes: { prep: number; cook: number; wait: number }
  parts: { name: Local | null; lines: { food: Local; amount: Amount | null; how?: Local }[] }[]
  steps: { text: Local; minutes: number | null }[]
  safety: Local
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
  drink: string
  safety: string
  parts: { name: string | null; lines: { food: string; how: string; measurement: string }[] }[]
  steps: { text: string; minutes: number | null }[]
}
