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

/** How someone eats, here and in the settings. */
export function eatRow(press: () => void) {
  const row = entry(ForkKnife, t('How you eat', 'Paano ka kumain', 'Come mangi'), press)
  const refresh = () => {
    const name = dietName(eats())
    row.set(name, fill(t('How you eat: {name}', 'Paano ka kumain: {name}', 'Come mangi: {name}'), { name }))
  }
  refresh()
  return { root: row.root, refresh }
}
export function answerRows(origin: (country: string) => string, ask: (what: Asked) => void) {
  const eat = eatRow(() => ask('eat'))
  const allergies = entry(WarningCircle, t('Allergies', 'Mga allergy', 'Allergie'), () => ask('allergies'))
  const countries = entry(Globe, t('Countries you love', 'Mga bansang gusto mo', 'Paesi che ami'), () =>
    ask('countries'),
  )
  const refresh = () => {
    eat.refresh()
    const avoided = readWish().allergies
    // Not "No allergies": all that is known here is that none was chosen.
    allergies.set(
      avoided.length
        ? listed(avoided.map(allergenWord))
        : t('None chosen', 'Wala pang napili', 'Nessuna indicata'),
    )
    const loved = answers()?.countries ?? []
    countries.set(
      loved.length ? listed(loved.map(origin)) : t('All countries', 'Lahat ng bansa', 'Tutti i paesi'),
    )
  }
  refresh()
  return { rows: [eat.root, allergies.root, countries.root], refresh }
}
