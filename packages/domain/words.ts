import type { Named } from '../contracts/plan.ts'

/** Something a person may name: an ingredient or a group of dishes, by every word it goes by. */
export type Nameable = {
  ids: string[]
  names: string[]
  /** The name of one dish, which people ask for as they do for a food. */
  dish?: true
}

/** Lower case, no accents, one kind of apostrophe: how every word is compared. */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/[’']/g, "'")
/** Small words that say nothing about which food is meant. */
export const FILLER = new Set(
  'the any some all both ang mga del della dei delle gli una uno alla alle agli allo more very'.split(' '),
)
/** Milk in Filipino, which without its last letter would be coconut milk. */
const WHOLE = new Set(['gatas'])
const stem = (word: string) => (WHOLE.has(word) ? word : word.replace(/ies$/, 'y').replace(/(?:es|s)$/, ''))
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
export const idsOf = (words: string, known: Nameable[], whole: boolean) => [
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
