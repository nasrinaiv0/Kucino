import { ALLERGENS, type Allergen } from '../contracts/nutrition.ts'
import type { Named, Understood } from '../contracts/plan.ts'
import { ALLERGEN_WORDS } from './allergens.ts'
import { FOODS } from './foods.ts'
import { AROUND, before, ending, type Kind, type List, lists, strip } from './lists.ts'
import { FILLER, idsOf, type Nameable, naming, plain, singles } from './words.ts'

/** Answers such as "I like this one" name no food. */
const POINTING = new Set(
  'this that these those them they one ones first second third last idea plan menu recipe cooking eating simple easy quick fast healthy good nice best new meal meals'.split(
    ' ',
  ),
)
const names = (words: string) => words.split(' ').some((part) => part.length > 2 && !FILLER.has(part))

export const allergenNames: Nameable[] = ALLERGENS.map((id) => ({
  ids: [id],
  names: [...ALLERGEN_WORDS[id]],
}))
export const foodNames: Nameable[] = FOODS.map(({ id, words }) => ({ ids: [id], names: [...words] }))
/** The allergens a word stands for. A food only near one of them gives none. */
export function allergensIn(word: string): Allergen[] {
  const found = idsOf(strip(plain(word), AROUND), allergenNames, true)
  return ALLERGENS.filter((id) => found.includes(id))
}
/** The favourite foods these words name. */
export const favourites = (words: string[]): Named[] =>
  words.flatMap((word) => {
    const ids = idsOf(strip(plain(word), AROUND), foodNames, true)
    return ids.length ? [{ word, ids }] : []
  })

/** "Un'allergia" and "all'uovo" in separate words, and what stands in brackets as part of the list. */
const spread = (text: string) =>
  text
    .replace(/(?<![\p{L}])(un|nessun|del|al)l?'(?=\p{L})/gu, '$1 ')
    .replace(/(?<![\p{L}])l'(?=\p{L})/gu, '')
    .replace(/[()[\]"“”]/g, ',')

/** The foods in these lists that someone does not want or cannot have. */
const refusedIn = (said: List[]) =>
  said.flatMap(({ kind, words }) => (kind === 'out' || kind === 'cannot' ? words : []))

/**
 * Everything a line says about foods: what someone is allergic to, what to leave out, what is
 * at home and what they like. An allergy that cannot be placed is always reported as unknown.
 */
export function foodsSaid(line: string, pantry: Nameable[]): Understood {
  const text = spread(line)
  const said = lists(text)
  const read: Understood = {}
  const allergens = new Set<Allergen>()
  const avoid = new Map<string, string[]>()
  const unknown = new Set<string>()
  const leave = (word: string) => {
    const ids = idsOf(word, pantry, false)
    if (ids.length) avoid.set(word, ids)
    else unknown.add(word.slice(0, 40))
  }
  const place = (word: string) => {
    // "My daughter to milk" is about milk.
    const food = word.replace(/^.*\s(?:to|sa|alla|alle|al|ai|agli)\s/u, '')
    if (!strip(food, AROUND)) return
    const known = allergensIn(food)
    for (const id of known) allergens.add(id)
    if (!known.length) leave(food)
    // Nuts are more than peanuts, and Kucino has looked for peanuts only.
    if (/^nuts?$/.test(strip(food, AROUND))) unknown.add('tree nuts')
  }
  const belongs = (word: string, joined: boolean) =>
    allergensIn(word).length > 0 || (joined && idsOf(word, pantry, true).length > 0)
  // From the last to the first, since the food of one allergy can stand right behind another.
  for (const [i, { kind, words, more, start }] of [...said.entries()].reverse()) {
    if (kind !== 'allergy') continue
    read.allergy = true
    if (/^c(?:o?e)liac/.test(text.slice(start))) allergens.add('wheat')
    else if (words.length && !words.includes('both')) {
      words.forEach(place)
      // Only what is plainly another allergen still belongs.
      for (const word of more) for (const id of allergensIn(word.trim())) allergens.add(id)
    } else {
      const named = before(text.slice(0, start), belongs)
      const earlier = said.slice(0, i)
      // "No shrimp, I'm allergic": what they do not want is what the allergy is to.
      const meant = named.length ? named : refusedIn(earlier).map(ending)
      meant.forEach(place)
      // They are allergies, so the lists they stood in no longer count them as anything else.
      for (const list of earlier) list.words = list.words.filter((word) => !meant.includes(ending(word)))
      // "I have an allergy" names nothing, and that must not pass as "nothing to avoid".
      if (!meant.length) unknown.add('')
    }
  }
  if (allergens.size || avoid.size) unknown.delete('')
  for (const [, food = ''] of text.matchAll(/(?<![\p{L}'])(\p{L}+)[\s-]free(?!\p{L})/gu)) {
    const known = allergensIn(food)
    for (const id of known) allergens.add(id)
    if (!known.length && idsOf(food, pantry, true).length) leave(food)
  }
  const of = (kind: Kind) => said.flatMap((list) => (list.kind === kind ? list.words : []))
  // Who cannot have milk may not have a trace of it, which is more than leaving milk out.
  for (const word of of('cannot')) {
    const known = allergensIn(word)
    for (const id of known) allergens.add(id)
    if (!known.length) leave(word)
  }
  for (const word of of('out')) {
    if (/^(?:gluten|glutine|lactose|lattosio)$/.test(word))
      for (const id of allergensIn(word)) allergens.add(id)
    else if (names(strip(word, POINTING))) leave(word)
    else if (names(word)) read.next = true
  }
  if (allergens.size) read.allergens = ALLERGENS.filter((id) => allergens.has(id))
  if (avoid.size) read.avoid = [...avoid].map(([word, ids]) => ({ word, ids }))
  if (unknown.size) read.unknown = [...unknown]
  // Having rice is not having rice noodles, so here a name must match as a whole.
  const home = naming(of('have'), singles(pantry), true)
  if (home.length) read.home = home
  const sure = of('like')
  const dishes = pantry.filter(({ dish }) => dish)
  const like = [...sure, ...of('perhaps')].flatMap((word) => {
    const [food] = favourites([word])
    return food ?? naming([word], dishes)
  })
  if (like.length) read.like = like
  const missing = sure.filter(
    (word) => !like.some((one) => one.word === word) && names(strip(word, POINTING)),
  )
  if (missing.length) read.missing = missing.map((word) => word.slice(0, 40))
  return read
}
