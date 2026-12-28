/**
 * One quiet line under the first question: the terms and the privacy policy, for whoever wants
 * to read them before answering. There is no box to tick and nothing waits for a press here.
 * Both are pages of the app itself, made elsewhere (#/legal).
 */
import { el, t } from '../ui.ts'

const TERMS = '#/legal/terms'
const PRIVACY = '#/legal/privacy'
/** Whether an address is one of the app's papers, or its help. */
export const isPaper = (address: string) => address.startsWith('#/legal/') || address === '#/help'

export function papersLine(read: (href: string) => void) {
  const link = (href: string, name: string) => {
    const node = el('a', '', name)
    node.href = href
    node.addEventListener('click', (event) => {
      event.preventDefault()
      read(href)
    })
    return node
  }
  return el(
    'p',
    'ask-papers',
    link(TERMS, t('Terms', 'Mga tuntunin', 'Condizioni')),
    el('span', '', ' · '),
    link(PRIVACY, t('Privacy', 'Privacy', 'Privacy')),
  )
}
