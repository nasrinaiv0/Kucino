/**
 * "Me": what this person told Kucino, and the dishes they love, cooked and planned. There are no
 * accounts, so it has no name, no picture and no points, and it says where all of this is kept.
 */
import type { Kitchen } from '../data.ts'
import type { Asked } from '../diet/ask.ts'
import { answers, eats } from '../diet/choice.ts'
import { Settings } from '../icons.ts'
import { connection } from '../plan/note.ts'
import { readWish } from '../plan/wish.ts'
import { head } from '../shell/chrome.ts'
import { entryTo } from '../shell/entry.ts'
import { meName, SETTINGS, settingsName } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { el, t } from '../ui.ts'
import { onWeek, theWeek } from '../week/store.ts'
import { answerRows } from './answers.ts'
import { cookedPart, type Doing, lovedPart, weekPart } from './dishes.ts'

type Actions = Doing & {
  /** Asks one of the first questions again, and calls `refresh` once it is answered. */
  ask: (what: Asked) => void
  back: HTMLElement
}

export function profilePage(kitchen: Kitchen, actions: Actions): Page {
  const name = meName()
  const said = answerRows(actions.origin, actions.ask)
  const note = connection(
    () =>
      void kitchen
        .reconnect()
        .catch(() => {})
        .then(refresh),
  )
  const parts = el('div', 'mine-parts')
  /** The server was asked and has had its time to answer. */
  let asked = false
  let drawn = ''
  function refresh() {
    said.refresh()
    const missing = asked && !kitchen.told
    note.update({ old: null, failed: missing, unread: false })
    // Only what changes the lists draws them again, so a finger or a keyboard keeps its place.
    const token = JSON.stringify([
      kitchen.every.length,
      kitchen.told,
      kitchen.saved,
      kitchen.history,
      theWeek(),
      eats(),
      answers()?.countries,
      readWish(),
    ])
    if (token === drawn) return
    drawn = token
    const { told } = kitchen
    parts.replaceChildren(
      weekPart(kitchen, actions),
      // Hearts are kept on this device too, for when there is no connection.
      ...(told || kitchen.saved.length ? [lovedPart(kitchen, actions)] : []),
      ...(told ? [cookedPart(kitchen, actions)] : []),
    )
  }
  const root = el(
    'main',
    'page profile',
    el(
      'div',
      'page-scroll',
      el(
        'header',
        'page-head',
        el('h1', '', name),
        el(
          'p',
          'quiet',
          t(
            'Kept on this device. Hearts and cooked dishes are also on Kucino’s server, under a random number.',
            'Nasa device na ito. Nasa server din ng Kucino ang mga puso at nalutong putahe, sa ilalim ng random na numero.',
            'Resta su questo dispositivo. Cuori e piatti cucinati sono anche sul server di Kucino, sotto un numero casuale.',
          ),
        ),
      ),
      el('div', 'entries', ...said.rows, entryTo(SETTINGS, Settings, settingsName())),
      parts,
      note.root,
    ),
    head(name),
    actions.back,
  )
  refresh()
  const forget = onWeek(refresh)
  return {
    root,
    title: `${name} · Kucino`,
    attached() {
      void kitchen.refresh().then(() => {
        asked = true
        refresh()
      })
    },
    refresh,
    dispose: forget,
  }
}
