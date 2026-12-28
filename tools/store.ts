/**
 * Holds the store texts in store/listing to what each store takes: node tools/store.ts
 *
 * Read on the stores' own pages on 27 December 2026: Apple's 30 letters for a name, Google's 80 for
 * the short description. The other limits are the ones both consoles have shown for years and were
 * not read again. A console refuses a text that is too long, so a wrong number here costs a minute.
 */
import { readFileSync } from 'node:fs'

export type Field = { file: string; limit: number; shown: boolean }
const field = (file: string, limit: number, shown = true): Field => ({ file, limit, shown })
export const FIELDS: readonly Field[] = [
  field('app-store/name.txt', 30),
  field('app-store/subtitle.txt', 30),
  field('app-store/promotional-text.txt', 170),
  field('app-store/keywords.txt', 100),
  field('app-store/description.txt', 4000),
  field('app-store/whats-new.txt', 4000),
  // Only the reviewer reads these, so they may name what the listing must not.
  field('app-store/review-notes.txt', 4000, false),
  field('google-play/title.txt', 30),
  field('google-play/short-description.txt', 80),
  field('google-play/full-description.txt', 4000),
  field('google-play/whats-new.txt', 500),
]
/** Apple refuses a listing that names another phone platform (rule 2.3.10). */
const ELSEWHERE = /\b(android|google play|play store|play console|apk|aab)\b/i
/** Nothing is sold and nobody signs in, and no one has certified anything. */
const NOT_OURS = /\b(premium|subscri\w+|sign[ -]?in|log[ -]?in|certified|guaranteed?|award[- ]winning)\b/i
/** Google asks this of every app about food and health that is not a medical device. */
const HEALTH = ['not a medical device', 'healthcare professional']
const letters = (text: string) => [...text.trimEnd()].length

/** What is wrong with one text. `people` are names that must not sell the app, such as chefs. */
export function problems(at: Field, text: string, people: readonly string[] = []): string[] {
  const found: string[] = []
  const say = (what: string) => found.push(`${at.file}: ${what}`)
  const size = letters(text)
  if (size === 0) say('empty')
  if (size > at.limit) say(`${size} letters, the store takes ${at.limit}`)
  if (text !== `${text.trim()}\n`) say('must end with one line break and have no space around it')
  if (at.file.startsWith('app-store/') && ELSEWHERE.test(text)) say('names another phone platform')
  if (at.file === 'app-store/keywords.txt') {
    const words = text.trim().split(',')
    if (words.some((word) => word !== word.trim().toLowerCase() || word === ''))
      say('small letters, commas, no spaces')
    if (new Set(words).size !== words.length) say('a keyword stands twice')
  }
  if (at.file === 'google-play/full-description.txt')
    for (const sentence of HEALTH) if (!text.includes(sentence)) say(`must say "${sentence}"`)
  if (!at.shown) return found
  const lower = text.toLowerCase()
  for (const name of people) if (lower.includes(name.toLowerCase())) say(`names ${name}`)
  const wrong = NOT_OURS.exec(text)
  if (wrong) say(`"${wrong[0]}" is not true of Kucino`)
  // The app makes nothing with AI while it runs. It may only say that pictures were made with it.
  for (const use of text.matchAll(/\bAI\b/g))
    if (!text.slice(0, use.index).endsWith('made with ')) say('"AI" only as "made with AI"')
  return found
}

/** Every text of the folder, with the names of the chefs the app shows. */
export function check(folder: URL, chefs: URL): string[] {
  const listed: unknown = JSON.parse(readFileSync(chefs, 'utf8'))
  const people = Array.isArray(listed)
    ? listed.flatMap((chef: unknown) =>
        typeof chef === 'object' && chef !== null && 'name' in chef && typeof chef.name === 'string'
          ? [chef.name]
          : [],
      )
    : []
  if (people.length === 0) return ['No chef names were found to keep out of the texts.']
  return FIELDS.flatMap((at) => problems(at, readFileSync(new URL(at.file, folder), 'utf8'), people))
}

if (import.meta.main) {
  const root = new URL('../', import.meta.url)
  const found = check(new URL('store/listing/', root), new URL('content/chefs/chefs.json', root))
  for (const line of found) console.error(line)
  if (found.length > 0) process.exit(1)
  console.log(`${FIELDS.length} store texts are within their limits`)
}
