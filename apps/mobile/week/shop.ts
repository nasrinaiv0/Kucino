/** One shopping list for the whole planner, for as many people as there are at the table. */

import { ApiError, type Kitchen, type WeekAnswer } from '../data.ts'
import { Basket, ChevronDown, Warning } from '../icons.ts'
import { type Change, edited, groceries } from '../plan/groceries.ts'
import { connection } from '../plan/note.ts'
import { weekForm } from '../plan/people.ts'
import { asRequest, keepWish, readWish, type Wish } from '../plan/wish.ts'
import { listed, people } from '../plan/words.ts'
import { backLink } from '../shell/back.ts'
import type { Page } from '../shell/page.ts'
import { plannerName } from '../shell/tabs.ts'
import { button, el, fill, icon, local, t } from '../ui.ts'
import { weekRequest } from './ask.ts'
import { inOrder, planned } from './days.ts'
import { shownWeek } from './shown.ts'
import { onWeek, theWeek } from './store.ts'

type Stage =
  | { status: 'loading'; before: WeekAnswer | null }
  | { status: 'ready'; answer: WeekAnswer }
  | { status: 'failed' }
const LINES = 7

export function shoppingPage(kitchen: Kitchen): Page {
  const name = t('Shopping list', 'Listahan ng bibilhin', 'Lista della spesa')
  /** Only what this person is shown is shopped for. */
  const week = () => shownWeek(theWeek(), kitchen.cards)
  let wish = readWish()
  let stage: Stage = { status: 'loading', before: null }
  let pending: AbortController | null = null

  const who = el('span', '')
  const change = button(
    'say',
    null,
    () =>
      weekForm({ adults: wish.adults, kids: wish.kids, budget: null }, null, ({ adults, kids }) =>
        set({ adults, kids }),
      ),
    who,
    icon(ChevronDown, 14),
  )
  const list = groceries({ cards: () => kitchen.cards, change: edit })
  const note = connection(() => void ask())
  const left = el('p', 'caution')
  const waiting = el('div', 'shop-waiting', ...Array.from({ length: LINES }, () => el('span', 'ghost line')))
  waiting.setAttribute('aria-hidden', 'true')
  const plan = el('a', 'primary', t('Open planner', 'Buksan ang planner', 'Apri la settimana'))
  plan.href = '#/planner'
  const none = el(
    'div',
    'shop-none',
    icon(Basket, 44),
    el('p', '', t('Nothing planned yet.', 'Wala pang nakaplano.', 'Ancora niente in programma.')),
    plan,
  )
  const root = el(
    'main',
    'page planner shopping',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', name), change),
      note.root,
      left,
      waiting,
      list.root,
      none,
    ),
    backLink('#/planner', plannerName()),
  )
  const answerOf = () =>
    stage.status === 'ready' ? stage.answer : stage.status === 'loading' ? stage.before : null

  function paint() {
    const answer = answerOf()
    const empty = !planned(week())
    root.setAttribute('aria-busy', String(stage.status === 'loading'))
    who.textContent = fill(t('For {who}', 'Para sa {who}', 'Per {who}'), {
      who: people(wish.adults, wish.kids),
    })
    none.hidden = !empty
    change.hidden = empty
    waiting.hidden = empty || stage.status !== 'loading' || Boolean(answer)
    note.update({
      old: !empty && answer?.old ? answer : null,
      failed: !empty && stage.status === 'failed',
      unread: false,
    })
    // The heading of the page names the list already.
    if (answer && !empty) list.update(answer.week.shop, { ...answer.week, title: '' })
    else list.root.hidden = true
    const off = new Set(answer && !empty ? answer.week.unsuited.map(({ recipeId }) => recipeId) : [])
    const dishes = kitchen.cards.filter(({ id }) => off.has(id)).map(({ title }) => local(title))
    left.hidden = !dishes.length
    left.replaceChildren(
      icon(Warning, 18),
      el(
        'span',
        '',
        fill(
          t('Not on this list: {dishes}', 'Wala sa listahang ito: {dishes}', 'Non in questa lista: {dishes}'),
          {
            dishes: listed(dishes),
          },
        ),
      ),
    )
  }
  /** A newer question calls an older one off, so a slow answer never covers a fresh one. */
  async function ask() {
    pending?.abort()
    const days = inOrder(week(), new Date())
    if (!planned(week())) return paint()
    const mine = new AbortController()
    pending = mine
    stage = { status: 'loading', before: answerOf() }
    paint()
    try {
      const answer = await kitchen.week(weekRequest(asRequest(wish), { days }), mine.signal)
      if (mine.signal.aborted) return
      stage = { status: 'ready', answer }
    } catch (error) {
      if (mine.signal.aborted) return
      if (error instanceof ApiError) console.warn('week', error)
      stage = { status: 'failed' }
    }
    paint()
  }
  function set(next: Partial<Wish>) {
    wish = { ...readWish(), ...next }
    keepWish(wish)
    void ask()
  }
  function edit(one: Change) {
    set(edited(wish, answerOf()?.week.request.home ?? [], one))
  }
  const forget = onWeek(() => void ask())
  paint()
  return {
    root,
    title: `${name} · Kucino`,
    attached: () => void ask(),
    dispose() {
      pending?.abort()
      forget()
    },
  }
}
