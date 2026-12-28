import type { Diet } from '../../../packages/domain/diet.ts'
import { suits } from '../../../packages/domain/diet.ts'
import { shelves } from '../explore/facets.ts'
import type { Meat } from '../meats/family.ts'
import { forget, preference, stored } from '../ui.ts'
import { type Answers, answersFrom, anything, lovedFirst } from './kept.ts'

const KEY = 'kucino-diet'
/** Kept on this device only: how someone eats can say what they believe. It is not in the iCloud copy. */
export const answers = () => answersFrom(stored(KEY))
export const eats = (): Diet => (answers() ?? anything()).eat
export const keepAnswers = (value: Answers) => preference(KEY, JSON.stringify(value))
export const forgetAnswers = () => forget(KEY)

type Named = { id: string; country: string }
/** The recipes this person is shown, those from the countries they love first. */
export function shownTo<Card extends Named>(cards: readonly Card[]): Card[] {
  const { eat, countries } = answers() ?? anything()
  const fitting = cards.filter(({ id }) => suits(shelves[id]?.suits, eat))
  return lovedFirst(fitting, countries, ({ country }) => [country])
}
/** Whether a kind of meat may be offered at all. */
export const offersMeat = (meat: Meat, eat = eats()) => eat === 'any' || (eat === 'halal' && meat !== 'pork')
