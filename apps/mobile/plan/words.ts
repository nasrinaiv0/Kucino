import type { Basket, Fit, Grocery, Meal } from '../../../packages/contracts/plan.ts'
import { fill, inSentence, t, tn, writing } from '../ui.ts'

/** Pesos from centavos. A budget reads better without ".00"; a list needs every line alike. */
export function peso(minor: number, round = false) {
  return new Intl.NumberFormat(writing, {
    style: 'currency',
    currency: 'PHP',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: round && minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100)
}
export function mealName(meal: Meal) {
  switch (meal) {
    case 'breakfast':
      return t('Breakfast', 'Almusal', 'Colazione')
    case 'lunch':
      return t('Lunch', 'Tanghalian', 'Pranzo')
    case 'snack':
      return t('Snack', 'Meryenda', 'Spuntino')
    default:
      return t('Dinner', 'Hapunan', 'Cena')
  }
}
/** Some languages put the meal or the day first, and a sentence starts with a capital. */
export const begun = (text: string) => text.replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase(writing))
/** A meal named in the middle of a sentence. */
export const mealIn = (meal: Meal) => inSentence(mealName(meal))
const grown = (count: number) =>
  tn(count, ['{n} adult', '{n} matanda', '{n} adulto'], ['{n} adults', '{n} matanda', '{n} adulti'])
const small = (count: number) =>
  tn(count, ['{n} child', '{n} bata', '{n} bambino'], ['{n} children', '{n} bata', '{n} bambini'])
export function people(adults: number, kids: number) {
  if (!kids) return grown(adults)
  if (!adults) return small(kids)
  return fill(t('{adults} and {children}', '{adults} at {children}', '{adults} e {children}'), {
    adults: grown(adults),
    children: small(kids),
  })
}
export const count = (value: number) => new Intl.NumberFormat(writing).format(value)
// The device writes a weight or a volume the way its language does: "750 g", "1.5 kg", "350 mL".
const measure = (value: number, unit: 'gram' | 'kilogram' | 'milliliter' | 'liter') =>
  new Intl.NumberFormat(writing, { style: 'unit', unit, maximumFractionDigits: 2 }).format(value)
/** How much of something: a weight, a volume, or so many bundles, packs or pieces. */
export function amount(size: number, unit: string) {
  switch (unit) {
    case 'g':
      return size >= 1000 ? measure(size / 1000, 'kilogram') : measure(size, 'gram')
    case 'ml':
      return size >= 1000 ? measure(size / 1000, 'liter') : measure(size, 'milliliter')
    case 'bundle':
      return tn(size, ['{n} bundle', '{n} tali', '{n} mazzo'], ['{n} bundles', '{n} tali', '{n} mazzi'])
    case 'pack':
      return tn(
        size,
        ['{n} pack', '{n} pakete', '{n} confezione'],
        ['{n} packs', '{n} pakete', '{n} confezioni'],
      )
    default:
      return tn(size, ['{n} piece', '{n} piraso', '{n} pezzo'], ['{n} pieces', '{n} piraso', '{n} pezzi'])
  }
}
/** What to put in the basket: whole bottles and packets as a count, loose food as a weight. */
export function toBuy({ buy }: Grocery) {
  if (!buy) return ''
  const packed = buy.per === buy.size && (buy.unit === 'g' || buy.unit === 'ml')
  return packed && buy.count > 1
    ? fill(t('{count} × {size}', '{count} × {size}', '{count} × {size}'), {
        count: count(buy.count),
        size: amount(buy.size, buy.unit),
      })
    : amount(buy.count * buy.size, buy.unit)
}
export function fitLine({ fits, left_minor, total_minor, unpriced }: Basket) {
  if (fits === 'over')
    return fill(t('{short} over', 'Sobra ng {short}', '{short} oltre'), { short: peso(-left_minor) })
  if (fits === 'unsure')
    return tn(
      unpriced,
      [
        '{known} or more. {n} price missing',
        '{known} o higit pa. {n} ang walang presyo',
        '{known} o più. Manca {n} prezzo',
      ],
      [
        '{known} or more. {n} prices missing',
        '{known} o higit pa. {n} ang walang presyo',
        '{known} o più. Mancano {n} prezzi',
      ],
      { known: peso(total_minor) },
    )
  return fill(t('Fits. {left} left', 'Kasya. May {left} pang tira', 'Ci sta. Restano {left}'), {
    left: peso(left_minor),
  })
}
/** A price for the face of a card. "₱458+" is at least that: the line under the card says why. */
export function priced(minor: number, fits: Fit) {
  const price = peso(minor)
  if (fits === 'fits') return price
  if (fits === 'over') return fill(t('{price}, over', '{price}, sobra', '{price}, oltre'), { price })
  return `${price}+`
}
/** What one more dish would add to the shop, and whether the budget still covers it. */
export function adding(minor: number, fits: Fit) {
  const price = peso(minor)
  if (fits === 'fits') return fill(t('+{price}', '+{price}', '+{price}'), { price })
  if (fits === 'over') return fill(t('+{price}, over', '+{price}, sobra', '+{price}, oltre'), { price })
  return fill(t('+{price} or more', '+{price} o higit pa', '+{price} o più'), { price })
}
/** A word as it was typed, for one that Kucino does not know. */
export const quoted = (word: string) => fill(t('“{word}”', '“{word}”', '“{word}”'), { word })
/** "a, b and c", joined the way the language in use joins a list. */
export const listed = (words: string[]) => new Intl.ListFormat(writing, { type: 'conjunction' }).format(words)
