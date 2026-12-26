import { MEALS, type Meal, type Named, type Understood } from '../contracts/plan.ts'

/** Something a person may name: an ingredient or a group of dishes, by every word it goes by. */
export type Nameable = { ids: string[]; names: string[] }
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

/** Lower case, no accents, one kind of apostrophe: how every word is compared. */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/[’']/g, "'")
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
/** The first of these patterns found as whole words. */
const first = (text: string, ...patterns: string[]) => {
  for (const pattern of patterns) {
    const found = new RegExp(`(?<![\\p{L}\\d])${pattern}(?![\\p{L}\\d])`, 'u').exec(text)
    if (found) return found
  }
  return null
}
const AMOUNT = '(\\d{1,3}(?:[, ]\\d{3})+|\\d{1,6})(?:\\.(\\d{1,2}))?\\s?(k)?'
const MEAL_WORDS: Record<Meal, string> = {
  breakfast: '(?:breakfast|almusal|agahan|colazione)',
  lunch: '(?:lunch|tanghalian|pranzo)',
  dinner: '(?:dinner|supper|hapunan|cena)',
}
const DAY =
  '(?:whole day|all day|full day|day menu|three meals|3 meals|buong araw|maghapon|tatlong kainan|tutta la giornata|tutto il giorno|tre pasti)'
const ORIGINS: Record<string, string> = {
  PH: '(?:filipino|filipina|pilipino|pinoy|philippines?|pilipinas|filippin[aeio]|filippine)',
  IT: '(?:italian[aeio]?|italya|italia|italy|italyano)',
  GB: '(?:british|english food|united kingdom|britanya|britannic[aio]|inglese)',
  any: '(?:any(?:where| country| food| cuisine)|kahit saan|kahit ano|qualsiasi|ovunque)',
}
const WITHOUT =
  '(?:no|without|avoid|not|skip|hate|bawal(?: ang)?|walang|huwag|ayaw(?: ng| ko ng)?|senza|niente|evita)'
const ALLERGY = '(?:allerg\\p{L}*|alerh\\p{L}*|intoller\\p{L}*|intoleran\\p{L}*)'
const HAVE =
  "(?:i have|we have|i've got|we've got|i already have|i still have|meron(?: na)?(?: akong| kaming)?|mayroon(?: na)?(?: akong| kaming)?|ho(?: gia)?|abbiamo(?: gia)?)"
const CHEAPER =
  '(?:cheaper|cheapest|less expensive|mas mura|pinakamura|tipid|piu economic[oa]|meno car[oa]|economic[oa])'
const NEXT = '(?:next|another|something else|iba(?:ng)?|sunod|susunod|altro|altra|prossim[ao])'
const STOCK =
  "(?:what (?:i|we) have|what(?:'s| is) (?:at home|in (?:my|our|the) (?:kitchen|pantry|fridge))|kung ano(?: ang)? (?:meron|mayroon)|ang nasa bahay|(?:quello|cio) che (?:ho|abbiamo))"
// One more at the table. "Another" alone asks for another dish, so a person must follow it.
const ONE_MORE = "(?:(?:one|1) more|another|isa pang|un(?:'| )altr[oa])"
const GROWN = '(?:people|person|adult|grown-?up|tao|katao|matanda|persona|adult[oa])'
const SMALL = '(?:kid|child|toddler|bata|bambin[oa]|figli[oa])'
/** Small words that say nothing about which food is meant. */
const FILLER = new Set(['the', 'any', 'some', 'ang', 'mga', 'del', 'della', 'gli', 'una', 'uno', 'more'])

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
      `(?:feed|feeds|for|para sa|per)\\s${COUNT}`,
    )?.[1],
  )
  if (kids !== undefined) read.kids = kids
  if (adults !== undefined) read.adults = adults
  else if (all !== undefined) {
    read.adults = Math.max(0, all - (kids ?? 0))
    read.kids = kids ?? 0
  }
}
const stem = (word: string) => word.replace(/ies$/, 'y').replace(/(?:es|s)$/, '')
/** Every word asked for is in the name. With `whole`, the name has no other word either. */
function matches(words: string, name: string, whole: boolean) {
  // The little words count on neither side: "riso al vapore" is asked for without its "al".
  const telling = (text: string) =>
    text
      .split(/[^\p{L}]+/u)
      .filter((word) => word.length > 2 && !FILLER.has(word))
      .map(stem)
  const have = plain(name)
    .split(/[^\p{L}]+/u)
    .map(stem)
  const want = telling(words)
  if (!want.length || !want.every((word) => have.includes(word))) return false
  return !whole || telling(plain(name)).every((word) => want.includes(word))
}
/** Everything known that these words name. */
const idsOf = (words: string, known: Nameable[], whole: boolean) => [
  ...new Set(
    known.filter(({ names }) => names.some((name) => matches(words, name, whole))).flatMap(({ ids }) => ids),
  ),
]
/** Only single ingredients can be "at home": a group such as "meat" names dishes too. */
export const singles = (pantry: Nameable[]) =>
  pantry.filter(({ ids }) => ids.every((id) => !id.startsWith('dish_')))
/**
 * What each of these words stands for, matched the way a typed line is. A word that names
 * nothing known is left out. With `whole`, a name must match in full: rice is not rice noodles.
 */
export function naming(words: string[], known: Nameable[], whole = false): Named[] {
  return words.flatMap((word) => {
    const ids = idsOf(plain(word), known, whole)
    return ids.length ? [{ word, ids }] : []
  })
}
/** Pork, for a diet that forbids it. Kucino can leave it out, and can certify nothing. */
export function porkOf(pantry: Nameable[]): Named | null {
  const ids = [...new Set(pantry.filter(({ names }) => names.includes('pork')).flatMap((one) => one.ids))]
  return ids.length ? { word: 'pork', ids } : null
}
// A list of foods ends where the person moves on to a meal, a country, a diet or the price.
const MOVES_ON = new RegExp(
  `^(?:${[...Object.values(MEAL_WORDS), DAY, CHEAPER, NEXT, 'halal|haram|kosher', ...Object.values(ORIGINS)].join('|')})(?![\\p{L}])`,
  'u',
)
/** The foods listed after each opening, such as "no" or "I have", matched against what is known. */
function listed(text: string, opening: string, known: Nameable[], whole = false) {
  const starts = [...text.matchAll(new RegExp(`(?<![\\p{L}\\d])${opening}\\s`, 'gu'))]
  const found = new Map<string, string[]>()
  const unknown = new Set<string>()
  for (const [i, start] of starts.entries()) {
    const from = start.index + start[0].length
    const clause = text.slice(from, starts[i + 1]?.index).split(/[.;!?\n]/)[0] ?? ''
    // A list goes on through commas and "and", and ends where another wish begins.
    for (const part of clause.split(/,|\s(?:and|or|at|o|e|ed|ni)\s/)) {
      const words = part
        .replace(/\s(?:for|para|per|with|please|budget|dish(?:es)?|na ako|na kami)\b.*$/u, '')
        .trim()
      if (!words || /\d/.test(words) || MOVES_ON.test(words)) break
      const ids = idsOf(words, known, whole)
      if (ids.length) found.set(words, ids)
      else unknown.add(words.slice(0, 40))
    }
  }
  const named: Named[] = [...found].map(([word, ids]) => ({ word, ids }))
  return { named, unknown: [...unknown], opened: starts.length > 0 }
}

/**
 * Reads a request typed in English, Filipino or Italian. It follows fixed rules, so it never
 * invents an answer: what it does not recognise stays out of the result.
 */
export function readRequest(input: string, pantry: Nameable[]): Understood {
  const text = plain(input)
  const read: Understood = {}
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
  for (const meal of MEALS) if (first(text, MEAL_WORDS[meal])) read.meal = meal
  if (first(text, DAY)) read.day = true
  for (const [origin, words] of Object.entries(ORIGINS)) if (first(text, words)) read.origin = origin
  const out = listed(text, `(?:${WITHOUT}|${ALLERGY}(?:\\s(?:to|sa|a|al|ai|alle|agli))?)`, pantry)
  const avoid = [...out.named]
  const unknown = [...out.unknown]
  if (first(text, ALLERGY)) {
    read.allergy = true
    // "I have an allergy" names nothing, and that must not pass as "nothing to avoid".
    if (!avoid.length && !unknown.length) unknown.push('')
  }
  const diet = first(text, '(halal|haram|kosher)')
  if (diet) {
    read.uncertified = true
    const pork = porkOf(pantry)
    if (pork && !avoid.some(({ word }) => word === 'pork')) avoid.push(pork)
  }
  if (avoid.length) read.avoid = avoid
  if (unknown.length) read.unknown = unknown
  // Having rice is not having rice noodles, so here a name must match as a whole.
  const home = listed(text, HAVE, singles(pantry), true).named
  if (home.length) read.home = home
  if (first(text, STOCK)) read.stock = true
  if (first(text, CHEAPER)) read.cheaper = true
  if (first(text, NEXT) && !extra) read.next = true
  return read
}
