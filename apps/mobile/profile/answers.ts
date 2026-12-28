/** What this person told Kucino about their food: three rows, and each is changed by a tap. */
import type { Asked } from '../diet/ask.ts'
import { answers, eats } from '../diet/choice.ts'
import { dietName } from '../diet/steps.ts'
import { allergenWord } from '../facts/allergy.ts'
import { ForkKnife, Globe, WarningCircle } from '../icons.ts'
import { readWish } from '../plan/wish.ts'
import { entry } from '../shell/entry.ts'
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
export function answerRows(origin: (country: string) => string, ask: (what: Asked) => void) {
  const eat = entry(ForkKnife, NAMES.eat(), () => ask('eat'))
  const allergies = entry(WarningCircle, NAMES.allergies(), () => ask('allergies'))
  const countries = entry(Globe, NAMES.countries(), () => ask('countries'))
  const refresh = () => {
    eat.set(eatNow(), eatSaid())
    allergies.set(allergiesNow())
    countries.set(countriesNow(origin))
  }
  refresh()
  return { rows: [eat.root, allergies.root, countries.root], refresh }
}
