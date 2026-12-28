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
import { fill } from '../shell/words.ts'
import { type Child, el, t, writing } from '../ui.ts'
import { mailRow } from './copy.ts'
import { licenceList } from './licences.ts'
import type { Reading } from './page.ts'

const TEXTS: Record<Exclude<Reading, 'licences' | 'help'>, LegalDocument> = {
  privacy: documents.privacy,
  terms: documents.terms,
  delete: documents.delete,
}
/**
 * A line of a text. The phone apps open no mail and no outside address, so those stay words to
 * read or copy. One of Kucino's own public pages leads to the same page inside the app.
 */
function line(text: string): Child[] {
  return addressesIn(text).map((part) => {
    const own = LEGAL_PAGES.find(({ address }) => part.text === SITE + address)
    if (!own) return part.kind === 'words' ? part.text : el('span', 'reading-address', part.text)
    const inside = el('a', '', part.text)
    inside.href = own.inApp
    return inside
  })
}
const paragraphs = (all: readonly string[] = []) => all.map((text) => el('p', '', ...line(text)))
function part({ heading, paragraphs: first, list, after }: Section) {
  const section = el(
    'section',
    '',
    el('h2', '', heading),
    ...paragraphs(first),
    list ? el('ul', '', ...list.map((item) => el('li', '', ...line(item)))) : null,
    ...paragraphs(after),
  )
  // Written in English whatever the app speaks, so it is read aloud as English and from the left.
  section.lang = 'en'
  section.dir = 'ltr'
  return section
}
function dated(version: string) {
  const day = updatedOn(version, writing)
  return el(
    'p',
    'quiet reading-dated',
    el('span', '', fill(t('Updated {day}', 'Na-update noong {day}', 'Aggiornato il {day}'), { day })),
    el('span', '', fill(t('Version {version}', 'Bersyon {version}', 'Versione {version}'), { version })),
  )
}
const whole = (doc: LegalDocument) => [dated(doc.version), ...doc.sections.map(part)]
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
