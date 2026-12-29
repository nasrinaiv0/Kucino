/** What this person told Kucino about their food: three rows, and each is changed by a tap. */
import { ACCOUNT, theDoor } from '../account/door.ts'
import { accountName, signInName } from '../account/names.ts'
import type { Asked } from '../diet/ask.ts'
import { answers, eats } from '../diet/choice.ts'
import { dietName } from '../diet/steps.ts'
import { allergenWord } from '../facts/allergy.ts'
import { ForkKnife, Globe, Heart, Person, Warning } from '../icons.ts'
import { readWish } from '../plan/wish.ts'
import { PREMIUM, plansShown } from '../plans/gate.ts'
import { planNow } from '../plans/now.ts'
import { entry, entryTo } from '../shell/entry.ts'
import { fill, t, writing } from '../ui.ts'

const listed = (names: string[]) => new Intl.ListFormat(writing, { type: 'unit' }).format(names)

/** The three answers as "Me" and the settings both show them, so the two can never differ. */
export const NAMES = {
  eat: () => t('How you eat', 'Paano ka kumain', 'Come mangi'),
  allergies: () => t('Allergies', 'Mga allergy', 'Allergie'),
  countries: () => t('Countries you love', 'Mga bansang gusto mo', 'Paesi che ami'),
}
export const eatNow = () => dietName(eats())
/** The row about eating in one phrase, for a screen reader. */
export const eatSaid = () =>
  fill(t('How you eat: {name}', 'Paano ka kumain: {name}', 'Come mangi: {name}'), { name: eatNow() })
export function allergiesNow() {
  const avoided = readWish().allergies
  // Not "No allergies": all that is known here is that none was chosen.
  return avoided.length
    ? listed(avoided.map(allergenWord))
    : t('None chosen', 'Wala pang napili', 'Nessuna indicata')
}
export function countriesNow(origin: (country: string) => string) {
  const loved = answers()?.countries ?? []
  return loved.length ? listed(loved.map(origin)) : t('All countries', 'Lahat ng bansa', 'Tutti i paesi')
}
/** Whether any allergy was chosen. A row that lists them then gives the list all the room it needs. */
export const hasAllergies = () => readWish().allergies.length > 0
/** Whether any country was chosen. Their names are long in many languages and need the same room. */
export const hasCountries = () => (answers()?.countries.length ?? 0) > 0
/**
 * The countries where there is little room: the first two and how many more, as in
 * "Philippines, Italy +2". A list that simply ran out would look as if the rest were not kept.
 */
export function countriesBrief(origin: (country: string) => string) {
  const loved = answers()?.countries ?? []
  if (loved.length <= 2) return countriesNow(origin)
  return `${listed(loved.slice(0, 2).map(origin))} +${loved.length - 2}`
}
/**
 * The row about countries in one phrase, for a screen reader and for voice control. It holds
 * the very words that are seen, so a long list is two names and a count here too: the rest is
 * one press away, and nobody has to hear ninety names first.
 */
export const countriesSaid = (origin: (country: string) => string) =>
  fill(t('Countries you love: {names}', 'Mga bansang gusto mo: {names}', 'Paesi che ami: {names}'), {
    names: countriesBrief(origin),
  })
export function answerRows(origin: (country: string) => string, ask: (what: Asked) => void) {
  const eat = entry(ForkKnife, NAMES.eat(), () => ask('eat'))
  const allergies = entry(Warning, NAMES.allergies(), () => ask('allergies'))
  const countries = entry(Globe, NAMES.countries(), () => ask('countries'))
  const refresh = () => {
    eat.set(eatNow(), eatSaid())
    allergies.root.classList.toggle('entry-whole', hasAllergies())
    allergies.set(allergiesNow())
    // Two names and how many more, as in the settings: a list cut short would look half kept.
    countries.root.classList.toggle('entry-whole', hasCountries())
    countries.set(countriesBrief(origin), countriesSaid(origin))
  }
  refresh()
  // Only where people can sign in. Who is signed in changes with a fresh start of the app.
  const { accounts, person } = theDoor()
  const account = accounts && entryTo(ACCOUNT, Person, person ? accountName() : signInName(), person?.email)
  const plan = plansShown() && entryTo(PREMIUM, Heart, 'Kucino Premium', planNow())
  const own = [account, plan].filter((row) => row !== false)
  return { rows: [...own, eat.root, allergies.root, countries.root], refresh }
}
