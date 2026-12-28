/** The settings, on a page of their own. A choice shows at once and the page stays where it is. */
import type { Kitchen } from '../data.ts'
import { offersMeat } from '../diet/choice.ts'
import { Bone, Languages, Play } from '../icons.ts'
import { welcomeAgain } from '../intro/index.ts'
import { rememberMeat } from '../meats/choice.ts'
import { meatPicker } from '../meats/swap.ts'
import { eatRow } from '../profile/answers.ts'
import { afterClose } from '../shell/after.ts'
import { head } from '../shell/chrome.ts'
import { entry } from '../shell/entry.ts'
import { languageSheet } from '../shell/language.ts'
import { settingsName } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { TONGUES } from '../shell/tongues.ts'
import { el, fill, icon, speak, t, tongue } from '../ui.ts'
import { steam, theme } from './look.ts'
import { papers } from './papers.ts'
import { privacy } from './privacy.ts'

type Actions = {
  /** Asks the first questions again, and calls `refresh` once they are answered. */
  ask: () => void
  /** Draws this page again, in another language. */
  again: () => void
  back: HTMLElement
}
/** The language was just chosen here, so its row gets the focus back on the page drawn anew. */
let spoken = false

export function settingsPage(kitchen: Kitchen, { ask, again, back }: Actions): Page {
  const name = settingsName()
  // One row for all the languages: the list is long, so it opens as a sheet of its own.
  const language = entry(Languages, t('Language', 'Wika', 'Lingua'), () => {
    const panel = languageSheet((tag) =>
      afterClose(panel, () => {
        void speak(tag).then(() => {
          spoken = true
          again()
        })
      }),
    )
  })
  const own = TONGUES.find(({ tag }) => tag === tongue)?.own ?? 'English'
  language.set(own, fill(t('Language: {name}', 'Wika: {name}', 'Lingua: {name}'), { name: own }))
  const eat = eatRow(ask)
  const film = entry(
    Play,
    t('Watch the intro', 'Panoorin ang pambungad', 'Guarda l’introduzione'),
    welcomeAgain,
  )
  const meat = el('section', '')
  let offered: string | null = null
  function refresh() {
    eat.refresh()
    // Someone who eats no meat has none to choose, and for halal there is no pork.
    const now = `${offersMeat('beef')} ${offersMeat('pork')}`
    if (now === offered) return
    offered = now
    meat.hidden = !offersMeat('beef')
    if (meat.hidden) meat.replaceChildren()
    else
      meat.replaceChildren(
        el(
          'h2',
          '',
          icon(Bone),
          t('Meat in pork dishes', 'Karne sa putaheng baboy', 'Carne nei piatti di maiale'),
        ),
        meatPicker(rememberMeat),
      )
  }
  refresh()
  const root = el(
    'main',
    'page settings',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', name)),
      el(
        'div',
        'setting-parts',
        el('div', '', el('div', 'entries', language.root, eat.root, film.root), meat),
        el('div', '', theme(), steam(), privacy(kitchen), papers()),
      ),
    ),
    head(name),
    back,
  )
  return {
    root,
    title: `${name} · Kucino`,
    attached() {
      if (spoken) language.root.focus({ preventScroll: true })
      spoken = false
    },
    refresh,
  }
}
