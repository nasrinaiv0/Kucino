/**
 * "Me": what this person told Kucino, and the dishes they planned, love and cooked. There are no
 * accounts, so it has no name, no picture and no points. The app itself is set in the settings,
 * behind the gear; where all of this is kept is one line, and "Your data" says the rest.
 */
import type { Session } from '../../../packages/contracts/cooking.ts'
import type { Kitchen } from '../data.ts'
import type { Asked } from '../diet/ask.ts'
import { answers, eats } from '../diet/choice.ts'
import { readWish } from '../plan/wish.ts'
import { DATA } from '../settings/data.ts'
import { dataName } from '../settings/words.ts'
import { head } from '../shell/chrome.ts'
import { glass } from '../shell/material.ts'
import { gearLink, meName } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { el, t } from '../ui.ts'
import { onWeek, theWeek } from '../week/store.ts'
import { answerRows } from './answers.ts'
import { allShown, cookedOf, cookedPart, FIRST } from './cooked.ts'
import { cookingNow, cookingPart } from './cooking.ts'
import { type Doing, lovedHidden, lovedOf, lovedPart, swipeBack, weekPart } from './dishes.ts'
import { type Heard, unheardWords, waitWords } from './part.ts'
import { place } from './place.ts'

type Actions = Doing & {
  /** Asks one of the first questions again, and calls `refresh` once it is answered. */
  ask: (what: Asked) => void
  /** Goes on with a dish that is being cooked, at the step it was left at. */
  cook: (session: Session) => void
  back: HTMLElement
}

export function profilePage(kitchen: Kitchen, actions: Actions): Page {
  const name = meName()
  const said = answerRows(actions.origin, actions.ask)
  /** The server was asked and has had its time to answer. */
  let asked = false
  // A server that stays silent is not a lost connection: only the device knows whether it has one.
  const heard = (): Heard =>
    kitchen.told ? 'yes' : !asked || kitchen.asking ? 'waiting' : navigator.onLine ? 'silent' : 'offline'
  // What a screen reader is told when someone asks again: that it waits, and how it ended.
  const says = el('p', 'me-says')
  says.setAttribute('role', 'status')
  function again() {
    asked = false
    says.textContent = waitWords()
    refresh()
    void kitchen
      .reconnect()
      .catch(() => {})
      .then(() => {
        asked = true
        refresh()
        const now = heard()
        says.textContent = now === 'offline' || now === 'silent' ? unheardWords(now) : ''
      })
  }
  const asking = () => ({ ...actions, heard: heard(), again })
  /** What decides which dishes this person is shown, and which of them carry a sign. */
  const food = () => [kitchen.every.length, readWish(), eats(), answers()?.countries]
  /** What the server says matters only while the device has nothing to show. */
  const unknown = (known: readonly unknown[]) => (known.length ? '' : heard())
  // Three places that stay where they are. Each is drawn again only when what it shows changes.
  const stove = place(
    () => [kitchen.every.length, cookingNow(kitchen)],
    () => cookingPart(kitchen, actions.cook),
  )
  const week = place(
    () => [food(), theWeek()],
    () => weekPart(kitchen, actions),
  )
  const loved = place(
    () => [food(), kitchen.saved, lovedHidden(kitchen) ? '' : unknown(lovedOf(kitchen))],
    () => lovedPart(kitchen, asking()),
    swipeBack,
  )
  const cooked = place(
    () => [food(), kitchen.history, unknown(cookedOf(kitchen)), allShown()],
    () => cookedPart(kitchen, asking(), showAll),
  )
  function showAll() {
    cooked.refresh()
    // The first of the rows that were not there before.
    const row = cooked.root.querySelectorAll<HTMLElement>('.me-list .row')[FIRST]
    if (row && !(row instanceof HTMLButtonElement)) row.tabIndex = -1
    row?.focus()
  }
  function refresh() {
    said.refresh()
    for (const one of [stove, week, loved, cooked]) one.refresh()
  }
  refresh()
  const kept = el('a', '', dataName())
  kept.href = DATA
  // The three answers explain themselves, so the group has a name for a screen reader only.
  const mine = el('section', 'mine-part', el('div', 'entries', ...said.rows))
  mine.setAttribute(
    'aria-label',
    t('What you told Kucino', 'Ang sinabi mo sa Kucino', 'Cosa hai detto a Kucino'),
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
          t(
            'On this device, partly on Kucino’s server.',
            'Dito, at bahagi sa server ng Kucino.',
            'Qui, e in parte sul server di Kucino.',
          ),
          ' ',
          kept,
        ),
      ),
      el(
        'div',
        'me-cols',
        el('div', 'me-col', stove.root, mine, week.root),
        el('div', 'me-col', loved.root, cooked.root),
      ),
      says,
    ),
    head(name, glass(gearLink())),
    actions.back,
  )
  const forget = onWeek(refresh)
  // The connection is back and the server is being asked again (main.ts). Until it has answered,
  // "Kucino did not answer" would not be true.
  const back = () => {
    refresh()
    void kitchen
      .reconnect()
      .catch(() => {})
      .then(refresh)
  }
  window.addEventListener('online', back)
  return {
    root,
    title: `${name} · Kucino`,
    attached() {
      swipeBack(root)
      void kitchen.refresh().then(() => {
        asked = true
        refresh()
      })
    },
    refresh,
    dispose() {
      forget()
      window.removeEventListener('online', back)
    },
  }
}
