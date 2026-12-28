/** The words of the pages to read. Fetched when one of them is opened, and kept for offline use. */
import documents from '../../../content/legal/documents.json'
import type { LegalDocument, Section } from '../../../packages/contracts/legal.ts'
import {
  addressesIn,
  LEGAL_PAGES,
  PRIVACY_MAIL,
  SITE,
  SUPPORT_MAIL,
  updatedOn,
} from '../../../packages/domain/legal.ts'
import { type Child, el, t, tongue, writing } from '../ui.ts'
import { mailRow } from './copy.ts'
import { licenceList } from './licences.ts'
import { namesIn } from './names.ts'
import type { Reading } from './page.ts'

const TEXTS: Record<Exclude<Reading, 'licences' | 'help'>, LegalDocument> = {
  privacy: documents.privacy,
  terms: documents.terms,
  delete: documents.delete,
  account: documents.account,
}
/**
 * A line of a text. The phone apps open no mail and no outside address, so those stay words to
 * read or copy. One of Kucino's own public pages leads to the same page inside the app. The
 * address of the page being read stays words: there it stands for the newest text on the web.
 */
function line(text: string, here: string): Child[] {
  return addressesIn(text).map((part) => {
    const own = LEGAL_PAGES.find(({ address }) => part.text === SITE + address)
    if (!own || own.inApp === here)
      return part.kind === 'words' ? part.text : el('span', 'reading-address', part.text)
    const inside = el('a', '', part.text)
    inside.href = own.inApp
    return inside
  })
}
function part({ heading, paragraphs: first, list, after }: Section, here: string) {
  const paragraphs = (all: readonly string[] = []) => all.map((text) => el('p', '', ...line(text, here)))
  const section = el(
    'section',
    '',
    el('h2', '', heading),
    ...paragraphs(first),
    list ? el('ul', '', ...list.map((item) => el('li', '', ...line(item, here)))) : null,
    ...paragraphs(after),
  )
  // Written in English whatever the app speaks, so it is read aloud as English and from the left.
  section.lang = 'en'
  section.dir = 'ltr'
  return section
}
/**
 * A label with a value in it. The value is kept whole and apart: where the label has no
 * translation yet it is English beside a day written from the right, and they must not mix.
 */
function told(label: string, mark: string, value: string) {
  const [before = '', after = ''] = label.split(mark)
  return el('span', '', before, el('bdi', '', value), after)
}
function dated(version: string) {
  return el(
    'p',
    'quiet reading-dated',
    told(
      t('Updated {day}', 'Na-update noong {day}', 'Aggiornato il {day}'),
      '{day}',
      updatedOn(version, writing),
    ),
    told(t('Version {version}', 'Bersyon {version}', 'Versione {version}'), '{version}', version),
  )
}
/**
 * The texts name buttons in English, and in another language nobody sees those words. So each
 * name a text uses stands here once beside what the app shows for it on this device.
 */
function named(doc: LegalDocument) {
  if (tongue.startsWith('en')) return []
  const pairs = namesIn(doc).filter(({ english, shown }) => english !== shown)
  if (!pairs.length) return []
  const list = el(
    'ul',
    'reading-names',
    ...pairs.map(({ english, shown }) => {
      const source = el('span', '', `“${english}”`)
      source.lang = 'en'
      source.dir = 'ltr'
      // The sign stands between the two, whichever way the page is written.
      return el('li', '', source, ' = ', el('bdi', '', shown))
    }),
  )
  return [list]
}
const whole = (doc: LegalDocument) => {
  const here = LEGAL_PAGES.find(({ id }) => id === doc.id)?.inApp ?? ''
  return [dated(doc.version), ...named(doc), ...doc.sections.map((section) => part(section, here))]
}
/** The questions people ask, and then how to write to Kucino, since no mail link can be opened here. */
function help() {
  const support: LegalDocument = documents.support
  return [
    ...whole(support),
    el(
      'section',
      '',
      el('h2', '', t('Write to us', 'Sumulat sa amin', 'Scrivici')),
      mailRow(t('Help', 'Tulong', 'Aiuto'), SUPPORT_MAIL),
      mailRow(t('Privacy', 'Privacy', 'Privacy'), PRIVACY_MAIL),
    ),
  ]
}
/** What a page shows under its heading. */
export async function written(what: Reading): Promise<HTMLElement[]> {
  if (what === 'licences') return licenceList()
  return what === 'help' ? help() : whole(TEXTS[what])
}
