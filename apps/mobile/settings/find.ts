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

/** The words that were typed, each to be found by itself. */
export const wordsOf = (query: string) => fold(query).split(/\s+/u).filter(Boolean)

/** Whether every typed word stands somewhere in these texts: a row's name, what it does, its group. */
export function matches(query: string, texts: readonly string[]) {
  const all = fold(texts.join(' '))
  return wordsOf(query).every((word) => all.includes(word))
}

/** One row as the search sees it, and the rows of a list that fit what was typed. */
export type Findable = { name: string; about: string; group: string }
export function found<Row extends Findable>(query: string, rows: readonly Row[]): Row[] {
  return rows.filter(({ name, about, group }) => matches(query, [name, about, group]))
}
