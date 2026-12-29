import type { Refusal } from '../../packages/contracts/owner.ts'
import type { Part, Section } from '../../packages/contracts/settings.ts'

/** Every name and plain line that more than one page says. */
export const PART_NAMES: Record<Part, { name: string; about: string }> = {
  chat: { name: 'Ask Kucino', about: 'The chat that finds a dish' },
  planner: { name: 'Planner', about: 'Meals for the week' },
  hearts: { name: 'Saved dishes', about: 'The heart on every dish' },
  voice: { name: 'Voice while cooking', about: 'Steps read aloud' },
  intro: { name: 'Welcome', about: 'Shown at the first start' },
  videos: { name: 'Videos', about: 'Cooking videos on a dish' },
  healthRing: { name: 'Health ring', about: 'The percentage on a dish' },
  steam: { name: 'Steam', about: 'Moving steam over the dishes' },
}
export const SECTION_NAMES: Record<Section, string> = {
  parts: 'Parts of the app',
  limits: 'Without a plan',
  look: 'Look for new people',
  notice: 'Notice on Home',
  dishes: 'Dishes',
  plans: 'Plans',
}
export const PALETTES = { cozy: 'Cozy', mono: 'Mono', olive: 'Olive' } as const
export const THEMES = { system: 'System', light: 'Light', dark: 'Dark' } as const
export const STORES = { apple: 'the App Store', google: 'Google Play' } as const

export type Trouble = Refusal | 'offline'
/** What went wrong and what to do about it. A page says something closer where it knows more. */
export const TROUBLE: Record<Trouble, string> = {
  wrong: 'That did not work. Check it and try again.',
  sign_in: 'Your hour is over. Sign in again.',
  no_owner: 'This sign-in no longer opens this site.',
  second_factor: 'The code is still needed.',
  unavailable: 'This is no longer there.',
  enrolled: 'An authenticator is already set up. Sign in again and use its code.',
  not_enrolled: 'The authenticator of this site is gone. Make a new set-up code and sign in with it.',
  bought: 'This plan was bought in a store. It is changed there.',
  is_owner: 'An owner cannot be deleted.',
  revision_conflict: 'This was changed somewhere else in the meantime.',
  no_purchase_yet: 'This can be switched on after the first real purchase.',
  wrong_address: 'That is not the address of this person.',
  wrong_time: 'Choose a day in the next ten years.',
  unknown_dish: 'One of these dishes is no longer in the menu. Take it out and save again.',
  invalid_request: 'This cannot be saved. Check what you typed.',
  too_soon: 'Too many tries. Wait a quarter of an hour.',
  accounts_unavailable: 'The accounts do not answer right now. Try again in a minute.',
  offline: 'No connection. Try again.',
}
export const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`
