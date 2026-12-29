/** The first three groups of the settings: what this person eats, how the app looks, and cooking. */

import { ACCOUNT, theDoor } from '../account/door.ts'
import { accountName, signInName } from '../account/names.ts'
import type { Asked } from '../diet/ask.ts'
import { offersMeat } from '../diet/choice.ts'
import {
  Bone,
  ForkKnife,
  Globe,
  Languages,
  Microphone,
  Palette,
  Person,
  Play,
  Warning,
  Wind,
} from '../icons.ts'
import { welcomeAgain } from '../intro/index.ts'
import { partOn } from '../plans/state.ts'
import {
  allergiesNow,
  countriesBrief,
  countriesSaid,
  eatNow,
  eatSaid,
  hasAllergies,
  hasCountries,
  NAMES,
} from '../profile/answers.ts'
import { afterClose } from '../shell/after.ts'
import { languageSheet } from '../shell/language.ts'
import { TONGUES } from '../shell/tongues.ts'
import { announce, fill, setSteam, speak, steamWanted, t, tongue } from '../ui.ts'
import { WORDS } from './everyday.ts'
import { LOOK, lookName, lookNow } from './look.ts'
import { group, rowFor, rowSwitch, rowTo } from './row.ts'
import { meatName, meatNow, meatSheet, voiceName, voiceSheet } from './sheets.ts'

export type Doing = {
  /** Asks one of the first questions again. The page is told to read its rows again afterwards. */
  ask: (what: Asked) => void
  origin: (country: string) => string
  /** Another language was chosen: the page is drawn again in it. */
  spoken: () => void
}
function food({ ask, origin }: Doing) {
  const eat = rowFor(
    {
      glyph: ForkKnife,
      name: NAMES.eat(),
      words: WORDS.eat(),
      about: t(
        'Anything, vegetarian or halal: which dishes Kucino shows you',
        'Kahit ano, vegetarian o halal: aling mga putahe ang ipinapakita ng Kucino',
        'Di tutto, vegetariano o halal: quali piatti ti mostra Kucino',
      ),
    },
    () => ask('eat'),
  )
  const allergies = rowFor(
    {
      glyph: Warning,
      name: NAMES.allergies(),
      words: WORDS.allergies(),
      about: t(
        'The foods Kucino warns you about',
        'Ang mga pagkaing binabalaan ka ng Kucino',
        'I cibi su cui Kucino ti avvisa',
      ),
    },
    () => ask('allergies'),
  )
  const countries = rowFor(
    {
      glyph: Globe,
      name: NAMES.countries(),
      words: WORDS.countries(),
      about: t(
        'The kitchens of the world you like best',
        'Ang mga lutuin ng mundo na pinakagusto mo',
        'Le cucine del mondo che preferisci',
      ),
    },
    () => ask('countries'),
  )
  const meat = rowFor(
    {
      glyph: Bone,
      name: meatName(),
      about: t(
        'Pork, beef, chicken or lamb in dishes that come with pork',
        'Baboy, baka, manok o tupa sa mga putaheng may baboy',
        'Maiale, manzo, pollo o agnello nei piatti con maiale',
      ),
    },
    () => meatSheet(() => meat.refresh()),
  )
  eat.refresh = () => eat.set(eatNow(), eatSaid())
  // Every allergy chosen is shown, under the name, however many there are: one left out of
  // sight could be taken for one that was not saved.
  allergies.refresh = () => {
    allergies.root.classList.toggle('set-whole', hasAllergies())
    allergies.set(allergiesNow())
  }
  // Two country names and a count are more than the far side holds in many languages.
  countries.refresh = () => {
    countries.root.classList.toggle('set-whole', hasCountries())
    countries.set(countriesBrief(origin), countriesSaid(origin))
  }
  // Someone who eats no meat has none to choose, and for halal there is no pork.
  meat.refresh = () => {
    meat.item.hidden = !offersMeat('beef')
    meat.set(meatNow())
  }
  return group(t('Food', 'Pagkain', 'Cibo'), [eat, allergies, countries, meat])
}
function look({ spoken }: Doing) {
  const appearance = rowTo(LOOK, {
    glyph: Palette,
    name: lookName(),
    words: WORDS.look(),
    about: t(
      'Theme, light or dark, and colour',
      'Tema, maliwanag o madilim, at kulay',
      'Tema, chiaro o scuro, e colore',
    ),
  })
  appearance.refresh = () => appearance.set(lookNow())
  const name = t('Language', 'Wika', 'Lingua')
  const language = rowFor(
    {
      glyph: Languages,
      name,
      words: WORDS.language(),
      about: t(
        'The language Kucino speaks to you in',
        'Ang wikang gamit ng Kucino sa iyo',
        'La lingua in cui Kucino ti parla',
      ),
    },
    () => {
      const panel = languageSheet((tag) =>
        afterClose(
          panel,
          () =>
            // Without its words the app would stay as it is under another language's name.
            void speak(tag).then((done) =>
              done
                ? spoken()
                : announce(
                    t(
                      'No connection. Try again later.',
                      'Walang koneksyon. Subukan mamaya.',
                      'Nessuna connessione. Riprova più tardi.',
                    ),
                  ),
            ),
        ),
      )
    },
  )
  const own = TONGUES.find(({ tag }) => tag === tongue)?.own ?? 'English'
  language.set(own, fill(t('Language: {name}', 'Wika: {name}', 'Lingua: {name}'), { name: own }))
  return { part: group(t('Look', 'Itsura', 'Aspetto'), [appearance, language]), language }
}
function cooking() {
  const steam = rowSwitch(
    {
      glyph: Wind,
      name: t('Steam', 'Singaw', 'Vapore'),
      words: WORDS.steam(),
      about: t(
        'Moving vapour over hot dishes',
        'Gumagalaw na singaw sa ibabaw ng mainit na putahe',
        'Vapore che si muove sui piatti caldi',
      ),
    },
    steamWanted(),
    setSteam,
  )
  // Another tab may have turned it since.
  steam.refresh = () => steam.root.setAttribute('aria-checked', String(steamWanted()))
  const voice = rowFor(
    {
      glyph: Microphone,
      name: voiceName(),
      words: WORDS.voice(),
      about: t(
        'Reading aloud, the microphone, and how to stop listening',
        'Pagbasa nang malakas, ang mikropono, at kung paano ihinto ang pakikinig',
        'Lettura ad alta voce, il microfono e come fermare l’ascolto',
      ),
    },
    voiceSheet,
  )
  const film = rowFor(
    {
      glyph: Play,
      name: t('Watch the intro', 'Panoorin ang pambungad', 'Guarda l’introduzione'),
      words: WORDS.intro(),
      about: t('The short welcome film', 'Ang maikling pelikula ng pagbati', 'Il breve film di benvenuto'),
    },
    welcomeAgain,
  )
  return group(t('Cooking', 'Pagluluto', 'In cucina'), [
    ...(partOn('steam') ? [steam] : []),
    ...(partOn('voice') ? [voice] : []),
    ...(partOn('intro') ? [film] : []),
  ])
}
/** Only where people can sign in. */
function account() {
  const { accounts, person } = theDoor()
  if (!accounts) return []
  const row = rowTo(ACCOUNT, {
    glyph: Person,
    name: person ? accountName() : signInName(),
    about: t(
      'Your dishes and week on every device, signing out and deleting the account',
      'Ang mga putahe at linggo mo sa bawat device, pag-sign out at pagbura ng account',
      'I tuoi piatti e la settimana su ogni dispositivo, uscire ed eliminare l’account',
    ),
  })
  row.set(person?.email ?? '')
  return [group(accountName(), [row])]
}
/** The groups, and the row of the language, which gets the focus back once the page is drawn anew. */
export function yours(doing: Doing) {
  const { part, language } = look(doing)
  return { groups: [...account(), food(doing), part, cooking()], language }
}
