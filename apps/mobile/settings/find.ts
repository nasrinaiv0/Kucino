/**
 * Finding a setting by the words a person would use for it. Capitals and accents do not matter,
 * and neither does the order of the words. Nothing here touches the page, so it is tested alone.
 */

/** A text without capitals and without the marks over and under its letters. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()

/** Small words that say nothing about which setting is meant: "dark mode", "my data". */
const SMALL = new Set(['mode', 'my', 'the', 'a', 'an', 'of', 'to'])
/** The words that were typed, each to be found by itself. Small words count only where there are no others. */
export function wordsOf(query: string) {
  const typed = fold(query).split(/\s+/u).filter(Boolean)
  const telling = typed.filter((word) => !SMALL.has(word))
  return telling.length ? telling : typed
}
/** A word without its plural ending, so "allergy" finds "allergies" and "countries" finds "country". */
export const stem = (word: string) =>
  word.length < 4 ? word : word.replace(/ies$/u, 'y').replace(/(?<=[^s])e?s$/u, '')

/**
 * Whether every typed word stands somewhere in these texts: a row's name, what it does, its
 * group, its everyday words. A word is found anywhere in a text, or as the start of one of its
 * words once both have lost their plural.
 */
export function matches(query: string, texts: readonly string[]) {
  const all = fold(texts.join(' '))
  const stems = all.split(/[^\p{L}\p{N}]+/u).map(stem)
  return wordsOf(query).every((word) => all.includes(word) || stems.some((one) => one.startsWith(stem(word))))
}

/** One row as the search sees it, and the rows of a list that fit what was typed. */
export type Findable = { name: string; about: string; group: string; words?: string }
export function found<Row extends Findable>(query: string, rows: readonly Row[]): Row[] {
  return rows.filter(({ name, about, group, words = '' }) => matches(query, [name, about, group, words]))
}
