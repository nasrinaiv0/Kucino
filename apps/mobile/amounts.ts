import type { Scaled } from '../../packages/contracts/cooking.ts'
import { fill, t, tn, writing } from './ui.ts'

/** A length of time as a recipe gives it. From an hour on it is said in hours and minutes. */
export function minutes(value: number) {
  const count = (n: number) => new Intl.NumberFormat(writing, { maximumFractionDigits: 1 }).format(n)
  const short = (n: number) => fill(t('{n} min', '{n} min', '{n} min'), { n: count(n) })
  const hours = Math.floor(value / HOUR)
  if (!hours) return short(value)
  const said = fill(t('{n} h', '{n} oras', '{n} h'), { n: count(hours) })
  return value % HOUR ? `${said} ${short(value % HOUR)}` : said
}
const HOUR = 60

export const portionLabel = (data: Scaled, count = data.portions) =>
  quantityLabel(data.recipe.servings, count)
/** Halves read as ½, the way they are typed and printed. */
export const shown = (count: string) => count.replace('.5', '½').replace(/^0½/, '½')
// Half a batch reads as one thing, so it takes the form a language keeps for one.
const counted = (count: string) => (count === '0.5' ? 1 : Number(count))
/** The unit alone, beside the field the number is typed in. */
export function unitLabel(servings: number | null, count: string) {
  return servings !== null
    ? tn(counted(count), ['serving', 'hain', 'porzione'], ['servings', 'hain', 'porzioni'])
    : tn(counted(count), ['batch', 'luto', 'dose'], ['batches', 'luto', 'dosi'])
}
/** "2 servings", "½ batch", "1–12 servings": an amount and its unit as one text. */
export function quantityLabel(servings: number | null, count: string, amount = shown(count)) {
  return servings !== null
    ? tn(
        counted(count),
        ['{amount} serving', '{amount} hain', '{amount} porzione'],
        ['{amount} servings', '{amount} hain', '{amount} porzioni'],
        { amount },
      )
    : tn(
        counted(count),
        ['{amount} batch', '{amount} luto', '{amount} dose'],
        ['{amount} batches', '{amount} luto', '{amount} dosi'],
        { amount },
      )
}
