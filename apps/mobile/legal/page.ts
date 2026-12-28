/**
 * The pages to read: the privacy policy, the terms, how to erase, the licences and help. Each is
 * a page of the app, because the phone apps open no other address. Only this frame is part of
 * the app's first load. The words come when such a page is opened (texts.ts). The public pages
 * have the same layout (tools/legal.ts).
 */
import { isPolicy, type Policy } from '../../../packages/domain/legal.ts'
import { Refresh } from '../icons.ts'
import type { Page } from '../shell/page.ts'
import { action, el, t } from '../ui.ts'
import { headingCard, policyTabs, topLine } from './frame.ts'

export type Reading = 'privacy' | 'terms' | 'delete' | 'account' | 'licences' | 'help'
const NAMES: Record<Reading, () => string> = {
  privacy: () => t('Privacy policy', 'Patakaran sa privacy', 'Informativa sulla privacy'),
  terms: () => t('Terms of use', 'Mga tuntunin ng paggamit', 'Termini di utilizzo'),
  delete: () => t('Erase your data', 'Burahin ang datos mo', 'Cancella i tuoi dati'),
  account: () => t('Delete your account', 'Burahin ang account mo', 'Elimina il tuo account'),
  licences: () => t('Licences', 'Mga lisensya', 'Licenze'),
  help: () => t('Help', 'Tulong', 'Aiuto'),
}
/** What such a page is called, for a row that leads to it. */
export const readingName = (what: Reading) => NAMES[what]()
/** Which of these pages an address such as `#/legal/terms` or `#/help` means, if any. */
export function readingAt(kind: string | undefined, id: string | undefined): Reading | null {
  if (kind === 'help') return id ? null : 'help'
  if (kind !== 'legal') return null
  return id === 'privacy' || id === 'terms' || id === 'delete' || id === 'account' || id === 'licences'
    ? id
    : null
}
/**
 * `moved` is told the new address when a tab is pressed. The page stays, so the fill can glide to
 * the tab, and the way back is still one step.
 */
export function readingPage(first: Reading, moved: (address: string) => void): Page {
  let what = first
  let turn = 0
  const title = () => `${readingName(what)} · Kucino`
  const top = topLine()
  const heading = headingCard()
  const text = el('div', 'reading-text')
  const name = () => {
    top.call(readingName(what))
    heading.call(readingName(what))
  }
  async function write() {
    const mine = ++turn
    text.setAttribute('aria-busy', 'true')
    // Licences have no day, so no room is kept for one.
    if (what === 'licences') heading.date(null)
    try {
      const texts = await import('./texts.ts')
      const { day, parts } = await texts.written(what)
      // Another tab was pressed while these words were on their way.
      if (mine !== turn) return
      heading.date(day)
      text.replaceChildren(...parts)
    } catch {
      if (mine !== turn) return
      heading.date(null)
      // Never opened with a connection, so the words are not on this device yet.
      text.replaceChildren(
        el(
          'p',
          '',
          t(
            'This did not open. Try again.',
            'Hindi ito nabuksan. Subukan muli.',
            'Non si è aperta. Riprova.',
          ),
        ),
        action(t('Try again', 'Subukan muli', 'Riprova'), Refresh, () => void write(), 'secondary'),
      )
    }
    text.removeAttribute('aria-busy')
  }
  function choose(next: Policy, address: string) {
    what = next
    name()
    moved(address)
    document.title = title()
    scroll.scrollTo(0, 0)
    void write()
  }
  const column = el('div', 'reading-column', heading.root, isPolicy(first) && policyTabs(first, choose), text)
  const scroll = el('div', 'page-scroll', column)
  // A long text may hold nothing to press, and a keyboard must still be able to scroll it.
  scroll.tabIndex = 0
  scroll.setAttribute('role', 'region')
  scroll.setAttribute('aria-labelledby', heading.id)
  name()
  void write()
  return { root: el('main', 'page reading', top.root, scroll), title: title() }
}
