/**
 * The exact data in the copy that "Download a copy" hands over: everything Kucino keeps about
 * a person on this device, and what its server returns for them, under names that can be read.
 * It stands at the end of a page in plain words (readable.ts). The file is in English. Only its
 * shape is here, so it is tested without a page or a server.
 */

/** What each thing kept in this browser is, in the order it is listed. */
const NAMES: Readonly<Record<string, string>> = {
  'kucino-diet': 'How you eat and countries you love',
  'kucino-food': 'Allergies, foods left out and favourite foods',
  'kucino-plan': 'Plan: budget, people, meal and wishes',
  'kucino-plan-reader': 'Whether the AI reader may read what you type',
  'kucino-ui-meat': 'Meat in pork dishes',
  'kucino-week': 'Planner',
  'kucino-week-base': 'Planner as your account last had it',
  'kucino-holder': 'Number of the account whose things are here',
  'kucino-premium': 'Your plan, as Kucino last said it',
  'kucino-first-day': 'The first day Kucino was used here',
  'kucino-owner-set': 'How Kucino is set for everybody',
  'kucino-loved': 'Dishes you love',
  'kucino-cooked': 'Dishes you cooked',
  'kucino-ui-lang': 'Language',
  'kucino-ui-theme': 'Light or dark',
  'kucino-ui-palette': 'Theme',
  'kucino-ui-accent': 'Colour',
  'kucino-ui-steam': 'Steam',
  'kucino-ui-glass': 'Glass drawing, a switch for support',
  'kucino-ui-pace': 'When this device was found slow',
  'kucino-intro-seen': 'Intro seen',
  'kucino-voice-told': 'That the Android app said what listening does',
  'kucino-cloud': 'Notes for the iCloud copy',
  'kucino-erase': 'An erasing the server has not heard of yet',
  'kucino-erase-lost': 'An erasing the server could not be told of',
  'kucino-cloud-empty': 'An erasing iCloud has not had yet',
}
/** What this browser keeps for use without a connection, as far as it is about the person. */
export type OfflineCopy = {
  hearts: unknown
  plan: unknown
  week: unknown
  cooking: readonly unknown[]
  /** Cooking steps taken without a connection that the server has not had yet. */
  unsent: number
  /** The recipes opened and kept, by name of dish and version. */
  recipes: readonly string[]
}
/** What the server answered for this person. */
export type ServerCopy = {
  number: string
  hearts: unknown
  cooked: unknown
  cooking: unknown
  /** Only for somebody signed in. */
  account?: { email: string; week: unknown }
}
export type CopyParts = {
  /** Every `kucino-` entry of this browser's storage, as it is kept. */
  kept: Readonly<Record<string, string>>
  offline: OfflineCopy | null
  /** Nothing where the server could not be reached. */
  server: ServerCopy | null
  made: Date
  /** The app's version and build. */
  release: string
}
const value = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}
function device({ kept, offline }: CopyParts) {
  const known = Object.keys(NAMES).filter((key) => key in kept)
  const others = Object.keys(kept)
    .filter((key) => !(key in NAMES))
    .sort()
  const entries = [...known, ...others].map((key) => [NAMES[key] ?? key, value(kept[key] ?? '')] as const)
  const forOffline = offline && {
    'Dishes you love': offline.hearts ?? [],
    'Last plan': offline.plan ?? null,
    'Last week plan': offline.week ?? null,
    'Cooking in progress': offline.cooking,
    'Cooking steps not sent yet': offline.unsent,
    'Recipes opened': offline.recipes,
  }
  return { ...Object.fromEntries(entries), 'Kept for use without a connection': forOffline ?? 'Nothing' }
}
/** The whole copy. Its top names are fixed: tests/unit/settings-copy.test.ts holds them. */
export function copyOf(parts: CopyParts) {
  const { server, made, release } = parts
  return {
    about: 'A copy of what Kucino holds about you. It was made on your device and sent to nobody.',
    made: made.toISOString(),
    app: release,
    onThisDevice: device(parts),
    onKucinosServer: server
      ? {
          'Your random number': server.number,
          ...(server.account && { 'Your email': server.account.email, Planner: server.account.week }),
          'Dishes you love': server.hearts,
          'Dishes you cooked': server.cooked,
          'Cooking in progress': server.cooking,
        }
      : 'Kucino’s server could not be reached when this copy was made.',
    notInThisFile: [
      'A cookie named "kucino" holds a random key for 7 days. The app cannot read it.',
      'The server also keeps a receipt of each cooking step and of each change, under your random number. No part of the app reads them back, so they are not here. "Erase my data" removes them.',
      'App files, language files and fonts kept for use without a connection.',
      'On an iPhone with the iCloud copy on, your saved dishes, language and look are also in your own iCloud.',
      'The web host receives your internet address with every request, like every website.',
    ],
  }
}
/** The name of the file, with the day it was made. It is a page that opens by a tap (readable.ts). */
export const copyName = (made: Date) => `kucino-my-data-${made.toISOString().slice(0, 10)}.html`
export const copyText = (parts: CopyParts) => JSON.stringify(copyOf(parts), null, 2)
