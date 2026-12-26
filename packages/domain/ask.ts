import { DAILY, type Named, type Understood } from '../contracts/plan.ts'
import {
  BALANCED,
  CHEAPER,
  DAY,
  first,
  GROWN,
  MEAL_WORDS,
  NEXT,
  ONE_MORE,
  ORIGINS,
  SMALL,
  STOCK,
  TIME,
  UNBALANCED,
  WEEK,
  without,
} from './phrases.ts'
import { foodsSaid } from './said.ts'
import type { Nameable } from './words.ts'
import { plain } from './words.ts'

/** Everyday words for whole groups, which no ingredient name spells out. */
export const GROUPS: { main?: string[]; ids?: string[]; words: string[] }[] = [
  { main: ['pork'], words: ['pork', 'baboy', 'maiale', 'suino', 'ham', 'bacon'] },
  { main: ['beef'], words: ['beef', 'baka', 'manzo', 'bovino'] },
  { main: ['chicken'], words: ['chicken', 'manok', 'pollo', 'poultry'] },
  { main: ['lamb'], words: ['lamb', 'mutton', 'tupa', 'kordero', 'agnello'] },
  {
    main: ['pork', 'beef', 'chicken', 'lamb', 'seafood'],
    ids: ['fish_sauce', 'bagoong', 'stock'],
    words: ['meat', 'karne', 'carne'],
  },
  {
    main: ['seafood'],
    ids: ['shrimp', 'bagoong', 'fish_sauce'],
    words: ['seafood', 'shellfish', 'crustaceans', 'prawns', 'hipon', 'gamberi', 'gamberetti', 'crostacei'],
  },
  { ids: ['fish_sauce', 'bagoong'], words: ['fish', 'isda', 'pesce'] },
  { ids: ['peanuts'], words: ['nuts', 'peanuts', 'mani', 'arachidi', 'noccioline'] },
  { ids: ['soy', 'spaghetti'], words: ['gluten', 'wheat', 'trigo', 'glutine', 'frumento', 'grano'] },
  { ids: ['milk', 'ube_ice', 'flan'], words: ['milk', 'dairy', 'lactose', 'gatas', 'latte', 'lattosio'] },
  { ids: ['flan', 'ube_ice'], words: ['egg', 'eggs', 'itlog', 'uova', 'uovo'] },
]

const NUMBERS: Record<string, number> = {}
for (const [value, words] of [
  'zero wala none',
  'one a an isa isang uno una un',
  'two dalawa dalawang due couple',
  'three tatlo tatlong tre',
  'four apat quattro',
  'five lima limang cinque',
  'six anim sei',
  'seven pito pitong sette',
  'eight walo walong otto',
  'nine siyam nove',
  'ten sampu sampung dieci',
].entries())
  for (const word of words.split(' ')) NUMBERS[word] = value
const COUNT = `(\\d{1,2}|${Object.keys(NUMBERS).join('|')})`
const count = (word: string | undefined) =>
  word === undefined ? undefined : /^\d/.test(word) ? Number(word) : NUMBERS[word]
const AMOUNT = '(\\d{1,3}(?:[, ]\\d{3})+|\\d{1,6})(?:\\.(\\d{1,2}))?\\s?(k)?'
function money(text: string) {
  const found = first(
    text,
    `(?:₱|php|budget(?: of| is|:)?|badyet(?: na|:)?|spesa(?: di)?|make it|gawing)\\s?₱?${AMOUNT}`,
    `${AMOUNT}\\s?(?:pesos?|piso|php|₱)`,
    // "1.5k" is always money, and a bare number is when it is too large to be people.
    '(\\d{1,3})(?:\\.(\\d{1,2}))?\\s?(k)',
    '(\\d{1,3}(?:,\\d{3})+|\\d{3,6})(?:\\.(\\d{1,2}))?\\s?(k)?',
  )
  if (!found?.[1]) return undefined
  const pesos = Number(`${found[1].replace(/[, ]/g, '')}.${found[2] ?? '0'}`) * (found[3] ? 1000 : 1)
  return Math.round(pesos * 100)
}
function people(text: string, read: Understood) {
  const adults = count(
    first(text, `${COUNT}\\s(?:na\\s)?(?:adults?|grown-?ups?|matanda(?:ng)?|adult[io])`)?.[1],
  )
  const kids = count(
    first(
      text,
      `${COUNT}\\s(?:na\\s)?(?:kids?|child(?:ren)?|toddlers?|bata(?:ng)?|bambin[aeio]|figl[io]i?)`,
    )?.[1],
  )
  const all = count(
    first(
      text,
      `${COUNT}\\s(?:na\\s)?(?:people|persons?|pax|of us|ka\\s?tao|katao|tao|person[ae])`,
      `(?:family|pamilya|famiglia)\\s(?:of|ng|na|di)\\s${COUNT}`,
      `(?:we are|we're|there are|kami ay|siamo(?: in)?)\\s${COUNT}`,
      `(?:feed|feeds|for|para sa|per)\\s${COUNT}(?!\\s${TIME}(?![\\p{L}]))`,
    )?.[1],
  )
  if (kids !== undefined) read.kids = kids
  if (adults !== undefined) read.adults = adults
  else if (all !== undefined) {
    read.adults = Math.max(0, all - (kids ?? 0))
    read.kids = kids ?? 0
  }
}
/** Pork, for a diet that forbids it. Kucino can leave it out, and can certify nothing. */
export function porkOf(pantry: Nameable[]): Named | null {
  const ids = [...new Set(pantry.filter(({ names }) => names.includes('pork')).flatMap((one) => one.ids))]
  return ids.length ? { word: 'pork', ids } : null
}
/**
 * Reads a request typed in English, Filipino or Italian. It follows fixed rules, so it never
 * invents an answer: what it does not recognise stays out of the result.
 */
export function readRequest(input: string, pantry: Nameable[]): Understood {
  const line = plain(input)
  const read: Understood = {}
  if (first(line, WEEK)) read.week = true
  // "For 7 days" is not seven people, and "next week" is not the next dish.
  const text = without(line, WEEK)
  const budget = money(text)
  if (budget !== undefined) read.budget = budget
  const extra = first(text, `${ONE_MORE}\\s${SMALL}`)
    ? 'child'
    : first(text, `${ONE_MORE}\\s${GROWN}`)
      ? 'adult'
      : null
  // "For one more person" is one more, not a household of one.
  if (extra) read.more = extra
  else people(text, read)
  // One of the three meals comes before a snack named with it.
  for (const meal of ['snack', ...DAILY] as const) if (first(text, MEAL_WORDS[meal])) read.meal = meal
  if (first(text, DAY)) read.day = true
  for (const [origin, words] of Object.entries(ORIGINS)) if (first(text, words)) read.origin = origin
  const { avoid = [], next, ...foods } = foodsSaid(text, pantry)
  Object.assign(read, foods)
  const diet = first(text, '(halal|haram|kosher)')
  if (diet) {
    read.uncertified = true
    const pork = porkOf(pantry)
    if (pork && !avoid.some(({ word }) => word === 'pork')) avoid.push(pork)
  }
  if (avoid.length) read.avoid = avoid
  if (first(text, UNBALANCED)) read.balance = false
  else if (first(text, BALANCED)) read.balance = true
  if (first(text, STOCK)) read.stock = true
  if (first(text, CHEAPER)) read.cheaper = true
  if ((first(text, NEXT) && !extra) || next) read.next = true
  return read
}
