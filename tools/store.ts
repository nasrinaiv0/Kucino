/**
 * Holds the store texts in store/listing to what each store takes: node tools/store.ts
 *
 * There are two sets. The files in `app-store` and `google-play` are true today: no account, and
 * nothing to buy. The files in their folders `plans` are for the day plans are sold, and take the
 * place of the file of the same name. Neither set may say what only the other one may.
 *
 * Read on Apple's own pages on 29 December 2026: 30 letters for a name (rule 2.3.7), and the two
 * links an app that sells plans needs in its description (developer.apple.com/app-store/subscriptions,
 * "your app and App Store metadata must include links to your Terms of Use and Privacy Policy").
 * Google's 80 for the short description was read on 27 December. The other limits are the ones both
 * consoles have shown for years and were not read again. A console refuses a text that is too long.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { APPLE_TERMS, SITE } from '../packages/domain/legal.ts'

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
  field('app-store/plans/description.txt', 4000),
  field('app-store/plans/whats-new.txt', 4000),
  field('app-store/plans/review-notes.txt', 4000, false),
  field('google-play/title.txt', 30),
  field('google-play/short-description.txt', 80),
  field('google-play/full-description.txt', 4000),
  field('google-play/whats-new.txt', 500),
  field('google-play/plans/full-description.txt', 4000),
  field('google-play/plans/whats-new.txt', 500),
]
/** Apple refuses a listing that names another phone platform (rule 2.3.10). */
const ELSEWHERE = /\b(android|google play|play store|play console|apk|aab)\b/i
/** While nothing is sold and nobody signs in, no text people read may speak of either. */
const NOT_YET = /\b(premium|subscri\w+|sign[ -]?in|log[ -]?in)\b/i
/** No one has certified anything, and nothing is promised for sure. */
const NOT_OURS = /\b(certified|guaranteed?|award[- ]winning)\b/i
/** What a text may say only while nothing is sold. */
const NOTHING_SOLD =
  /\b(nothing (?:to buy|is sold)|sells nothing|no (?:purchases?|subscriptions?|payments?)|(?:always|completely|totally) free|free (?:forever|of charge))\b/i
/** A price comes from the store alone and is written nowhere: the owner sets it in the two consoles. */
const PRICE =
  /[$€£₱¥₹]\s?\d|\d\s?[$€£₱¥₹]|\b(?:USD|EUR|GBP|PHP)\s?\d|\d\s?(?:USD|EUR|GBP|PHP|dollars?|euros?|pesos?|cents?)\b/i
/** What somebody has to know of a plan before buying it: its name, how long it lasts, and how it ends. */
const PLAN = ['Kucino Premium Monthly', '1 month', 'Kucino Premium Yearly', '1 year', 'renews', 'ancel']
/**
 * Google's words for a health app that is no medical device, and its reminder (Health Content and
 * Services, support.google.com/googleplay/android-developer/answer/12261419, read 29 December 2026).
 */
const HEALTH = [
  'not a medical device and does not diagnose, treat, cure, or prevent any medical condition',
  'healthcare professional',
]
const letters = (text: string) => [...text.trimEnd()].length
const DESCRIPTION = /\/(?:full-)?description\.txt$/

/** The links a description has to hold. A link broken over two lines, or with a full stop behind it, is none. */
function links(at: Field, text: string, say: (what: string) => void) {
  const ends = text.split('\n').map((line) => line.trimEnd().split(' ').at(-1))
  for (const page of ['/privacy', '/terms'])
    if (!ends.includes(`${SITE}${page}`)) say(`must link to ${SITE}${page} at the end of a line`)
  if (at.file.startsWith('app-store/')) {
    // Apple's own words for the link, so that a reviewer finds it at a glance.
    if (!text.split('\n').includes(`Terms of Use (EULA): ${APPLE_TERMS}`))
      say(`must have the line "Terms of Use (EULA): ${APPLE_TERMS}"`)
  } else if (text.includes('apple.com')) say('links to Apple')
}
/** What is wrong with one text. `people` are names that must not sell the app, such as chefs. */
export function problems(at: Field, text: string, people: readonly string[] = []): string[] {
  const found: string[] = []
  const say = (what: string) => found.push(`${at.file}: ${what}`)
  const size = letters(text)
  const plans = at.file.includes('/plans/')
  if (size === 0) say('empty')
  if (size > at.limit) say(`${size} letters, the store takes ${at.limit}`)
  if (text !== `${text.trim()}\n`) say('must end with one line break and have no space around it')
  if (at.file.startsWith('app-store/') && ELSEWHERE.test(text)) say('names another phone platform')
  const price = PRICE.exec(text)
  if (price) say(`names a price ("${price[0]}"), and only the store may`)
  const nothing = NOTHING_SOLD.exec(text)
  if (plans && nothing) say(`sells plans and says "${nothing[0]}"`)
  if (at.file.endsWith('/keywords.txt')) {
    const words = text.trim().split(',')
    if (words.some((word) => word !== word.trim().toLowerCase() || word === ''))
      say('small letters, commas, no spaces')
    if (new Set(words).size !== words.length) say('a keyword stands twice')
  }
  if (at.file.endsWith('/full-description.txt'))
    for (const sentence of HEALTH) if (!text.includes(sentence)) say(`must say "${sentence}"`)
  if (DESCRIPTION.test(at.file)) {
    links(at, text, say)
    if (plans) for (const word of PLAN) if (!text.includes(word)) say(`sells plans without "${word}"`)
  }
  if (!at.shown) return found
  const lower = text.toLowerCase()
  for (const name of people) if (lower.includes(name.toLowerCase())) say(`names ${name}`)
  const wrong = NOT_OURS.exec(text) ?? (plans ? null : NOT_YET.exec(text))
  if (wrong) say(`"${wrong[0]}" is not true of Kucino${plans ? '' : ' today'}`)
  // The app makes nothing with AI while it runs. It may only say that pictures were made with it.
  for (const use of text.matchAll(/\bAI\b/g))
    if (!text.slice(0, use.index).endsWith('made with ')) say('"AI" only as "made with AI"')
  return found
}
/**
 * The field a file belongs to. A text in another language lies in a folder named after it, such as
 * `app-store/it/description.txt`, and keeps to the same rules: Apple asks for the link to its
 * agreement in every language the description has.
 */
export function fieldOf(file: string): Field | null {
  const plain = file.replace(/^([^/]+\/)[a-z]{2,3}(?:-[A-Za-z]{2,4})?\//, '$1')
  const known = FIELDS.find((one) => one.file === plain)
  return known ? { ...known, file } : null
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
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.txt'))
  const gone = FIELDS.filter(({ file }) => !files.includes(file)).map(({ file }) => `${file}: missing`)
  return [
    ...gone,
    ...files.sort().flatMap((file) => {
      const at = fieldOf(file)
      if (!at) return [`${file}: belongs to no field of a store`]
      return problems(at, readFileSync(new URL(file, folder), 'utf8'), people)
    }),
  ]
}

if (import.meta.main) {
  const root = new URL('../', import.meta.url)
  const found = check(new URL('store/listing/', root), new URL('content/chefs/chefs.json', root))
  for (const line of found) console.error(line)
  if (found.length > 0) process.exit(1)
  console.log(`${FIELDS.length} store texts keep to the rules`)
}
