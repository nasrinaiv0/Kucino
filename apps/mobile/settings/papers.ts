/** The last three groups of the settings: privacy, help, and what Kucino is. */
import { Copyright, Document, Folder, Help, Info, ShieldCheck } from '../icons.ts'
import { clip } from '../shell/clip.ts'
import { announce, t } from '../ui.ts'
import { DATA, dataName } from './data.ts'
import { WORDS } from './everyday.ts'
import { group, rowFor, rowTo } from './row.ts'
import { release, releaseText } from './version.ts'

/** The app's papers. They are pages of the app itself, made elsewhere: the settings only lead there. */
const PRIVACY = '#/legal/privacy'
const TERMS = '#/legal/terms'
const LICENCES = '#/legal/licences'
const HELP = '#/help'

function version() {
  const row = rowFor(
    {
      glyph: Info,
      name: t('Version', 'Bersyon', 'Versione'),
      words: WORDS.version(),
      about: t(
        'The version and build of this app. Press to copy it.',
        'Ang bersyon at build ng app na ito. Pindutin para kopyahin.',
        'La versione e la build di questa app. Premi per copiarla.',
      ),
    },
    () =>
      void clip(releaseText()).then((copied) =>
        announce(
          copied
            ? t('Copied', 'Nakopya', 'Copiato')
            : t('Could not copy', 'Hindi nakopya', 'Copia non riuscita'),
        ),
      ),
    false,
  )
  // Only the number people know from the store. The build goes along when it is copied.
  row.set(release.version)
  return row
}
export function papers() {
  const data = rowTo(DATA, {
    glyph: Folder,
    name: dataName(),
    words: WORDS.data(),
    about: t(
      'What Kucino keeps about you, a copy of it, and erasing it',
      'Ang itinatago ng Kucino tungkol sa iyo, kopya nito, at pagbura nito',
      'Cosa conserva Kucino su di te, una copia, e come cancellarlo',
    ),
  })
  const policy = rowTo(PRIVACY, {
    glyph: ShieldCheck,
    name: t('Privacy policy', 'Patakaran sa privacy', 'Informativa sulla privacy'),
    words: WORDS.policy(),
    about: t(
      'How Kucino handles what it knows about you',
      'Paano hinahawakan ng Kucino ang alam nito tungkol sa iyo',
      'Come Kucino tratta ciò che sa di te',
    ),
  })
  const help = rowTo(HELP, {
    glyph: Help,
    name: t('Help and contact', 'Tulong at pakikipag-ugnayan', 'Aiuto e contatti'),
    words: WORDS.help(),
    about: t(
      'Questions, answers, and how to write to us',
      'Mga tanong, sagot, at kung paano sumulat sa amin',
      'Domande, risposte e come scriverci',
    ),
  })
  const terms = rowTo(TERMS, {
    glyph: Document,
    name: t('Terms of use', 'Mga tuntunin ng paggamit', 'Condizioni d’uso'),
    words: WORDS.terms(),
    about: t(
      'The rules for using Kucino',
      'Ang mga patakaran sa paggamit ng Kucino',
      'Le regole per usare Kucino',
    ),
  })
  const licences = rowTo(LICENCES, {
    glyph: Copyright,
    name: t('Licences', 'Mga lisensya', 'Licenze'),
    words: WORDS.licences(),
    about: t(
      'Fonts, icons, code and recipes made by others',
      'Mga font, icon, code at resipe na gawa ng iba',
      'Caratteri, icone, codice e ricette di altri',
    ),
  })
  return [
    group(t('Privacy', 'Privacy', 'Privacy'), [data, policy]),
    group(t('Help', 'Tulong', 'Aiuto'), [help]),
    group(t('About', 'Tungkol', 'Informazioni'), [terms, licences, version()]),
  ]
}
/** The quiet last line of the page. The name is the publisher's own, in every language. */
export const maker = () =>
  t(
    'Kucino is a product of NasrinAI.',
    'Ang Kucino ay produkto ng NasrinAI.',
    'Kucino è un prodotto di NasrinAI.',
  )
