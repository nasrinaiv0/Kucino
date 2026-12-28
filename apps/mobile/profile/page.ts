/**
 * "Me": what this person told Kucino, and the dishes they planned, love and cooked. There are no
 * accounts, so it has no name, no picture and no points. The app itself is set in the settings,
 * behind the gear; where all of this is kept is one line, and "Your data" says the rest.
 */
import type { Kitchen } from '../data.ts'
import type { Asked } from '../diet/ask.ts'
import { answers, eats } from '../diet/choice.ts'
import { readWish } from '../plan/wish.ts'
import { DATA, dataName } from '../settings/data.ts'
import { head } from '../shell/chrome.ts'
import { glass } from '../shell/material.ts'
import { gearLink, meName } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { el, t } from '../ui.ts'
import { onWeek, theWeek } from '../week/store.ts'
import { answerRows } from './answers.ts'
import { cookedPart, type Doing, lovedPart, weekPart } from './dishes.ts'
import { type Heard, part } from './part.ts'

type Actions = Doing & {
  /** Asks one of the first questions again, and calls `refresh` once it is answered. */
  ask: (what: Asked) => void
  back: HTMLElement
}

export function profilePage(kitchen: Kitchen, actions: Actions): Page {
  const name = meName()
  const said = answerRows(actions.origin, actions.ask)
  /** The server was asked and has had its time to answer. */
  let asked = false
  let drawn = ''
  // Three places that stay where they are. What stands in each is drawn again when it changes.
  let shown: HTMLElement[] = [el('div'), el('div'), el('div')]
  const heard = (): Heard =>
    kitchen.told
      ? 'yes'
      : !asked
        ? 'waiting'
        : kitchen.disconnected || !navigator.onLine
          ? 'offline'
          : 'silent'
  function again() {
    asked = false
    refresh()
    void kitchen
      .reconnect()
      .catch(() => {})
      .then(() => {
        asked = true
        refresh()
      })
  }
  function refresh() {
    said.refresh()
    // Only what changes the lists draws them again, so a finger or a keyboard keeps its place.
    const token = JSON.stringify([
      kitchen.every.length,
      heard(),
      kitchen.saved,
      kitchen.history,
      theWeek(),
      eats(),
      answers()?.countries,
      readWish(),
    ])
    if (token === drawn) return
    drawn = token
    const asking = { ...actions, heard: heard(), again }
    const next = [weekPart(kitchen, actions), lovedPart(kitchen, asking), cookedPart(kitchen, asking)]
    const held = shown.findIndex((one) => one.contains(document.activeElement))
    for (const [at, one] of shown.entries()) one.replaceWith(next[at] ?? one)
    shown = next
    // The row that was pressed is gone. Its heading says where the keyboard still is.
    if (held >= 0) shown[held]?.querySelector('h2')?.focus()
  }
  const kept = el('a', '', dataName())
  kept.href = DATA
  const food = part(
    { title: t('Your food', 'Ang pagkain mo', 'Il tuo cibo') },
    el('div', 'entries', ...said.rows),
  )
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
          'quiet me-kept',
          el(
            'span',
            '',
            t(
              'Kept on this device, and in part on Kucino’s server.',
              'Nasa device na ito, at bahagi nito ay nasa server ng Kucino.',
              'Resta su questo dispositivo, e in parte sul server di Kucino.',
            ),
          ),
          ' ',
          kept,
        ),
      ),
      el('div', 'me-cols', el('div', 'me-col', food, shown[0]), el('div', 'me-col', shown[1], shown[2])),
    ),
    head(name, glass(gearLink())),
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
