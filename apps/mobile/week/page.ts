/** The planner: one day of the week at a time, as large pictures. */

import { animate } from 'motion/mini'
import { MEALS, type Meal } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { daysFull } from '../account/door.ts'
import type { Kitchen } from '../data.ts'
import { cautionOf } from '../facts/caution.ts'
import { Basket, ChevronRight } from '../icons.ts'
import { chosenMeat } from '../meats/choice.ts'
import { gather, standIn } from '../meats/family.ts'
import { readWish } from '../plan/wish.ts'
import { mealIn } from '../plan/words.ts'
import { head } from '../shell/chrome.ts'
import { glass } from '../shell/material.ts'
import { meLink } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { plannerName, type Tab } from '../shell/tabs.ts'
import { announce, el, fill, icon, local, modalOpen, motion, t } from '../ui.ts'
import { type Dated, daysFrom, keyOf, planned, withMeal } from './days.ts'
import { mealCard } from './meals.ts'
import { dayName } from './names.ts'
import { chooseDish } from './picker.ts'
import { shownWeek } from './shown.ts'
import { plannedMeal } from './slot.ts'
import { keepWeek, onWeek, theWeek } from './store.ts'
import { strip } from './strip.ts'
import { turner } from './turner.ts'

type Actions = {
  open: (card: RecipeCard) => void
  bar: (tab: Tab) => HTMLElement
}
type Slot = { day: string; meal: Meal }
/** The day last looked at, so coming back from a recipe finds it in front. */
let last: string | null = null
const MINUTE = 60_000

export function weekPage(kitchen: Kitchen, actions: Actions): Page {
  let days = daysFrom(new Date())
  let week: Dated = theWeek()
  const at = () =>
    Math.max(
      0,
      days.findIndex((date) => keyOf(date) === last),
    )
  const dates = strip((index) => row.show(index))
  const row = turner({
    start: at(),
    moving: dates.follow,
    turned(index) {
      dates.mark(index)
      last = days[index] ? keyOf(days[index]) : null
    },
  })
  const find = (id: string | undefined) => standIn(kitchen.cards, id)
  const cardFor = ({ day, meal }: Slot) => find(week[day]?.[meal])
  const title = ({ day }: Slot) => {
    const ahead = days.findIndex((date) => keyOf(date) === day)
    const date = days[ahead]
    return date ? dayName(date, ahead) : ''
  }

  function put(slot: Slot, id: string | null) {
    // Another tab may have changed the week meanwhile, so the change is made to what is kept now.
    const before = theWeek()
    const after = withMeal(before, slot.day, slot.meal, id)
    if (daysFull(before, after)) return void import('../account/limit.ts').then((one) => one.daysLimit())
    keepWeek(after)
    const node = row.root.querySelector<HTMLElement>(`[data-slot="${slot.day} ${slot.meal}"]`)
    node?.focus({ preventScroll: true })
    if (!node || !id || !motion()) return
    // The dish comes down on its place and rests.
    animate(node, { transform: ['scale(1.06)', 'scale(1)'] }, { type: 'spring', stiffness: 300, damping: 28 })
  }
  const choose = (slot: Slot) =>
    chooseDish({
      cards: gather(kitchen.cards, chosenMeat()),
      meal: slot.meal,
      title: fill(t('{day}, {meal}', '{day}, {meal}', '{day}, {meal}'), {
        day: title(slot),
        meal: mealIn(slot.meal),
      }),
      food: readWish(),
      now: cardFor(slot)?.id ?? null,
      choose(id) {
        put(slot, id)
        const card = find(id)
        if (card)
          announce(
            fill(t('{dish} is planned.', 'Nakaplano na ang {dish}.', '{dish} è in programma.'), {
              dish: local(card.title),
            }),
          )
      },
    })
  function press(slot: Slot) {
    const card = cardFor(slot)
    if (!card) return choose(slot)
    plannedMeal({
      card,
      meal: slot.meal,
      day: title(slot),
      caution: cautionOf(card, readWish()),
      see: () => actions.open(card),
      change: () => choose(slot),
      remove: () => put(slot, null),
    })
  }

  const shop = el(
    'a',
    'row shop-link',
    icon(Basket, 24),
    el(
      'span',
      'row-text',
      el('strong', '', t('Shopping list', 'Listahan ng bibilhin', 'Lista della spesa')),
      el('small', '', t('For this week', 'Para sa linggong ito', 'Per questa settimana')),
    ),
    icon(ChevronRight, 18),
  )
  shop.href = '#/planner/shopping'
  const help = el(
    'a',
    'primary',
    t('Plan my whole week', 'Planuhin ang buong linggo ko', 'Pianifica la mia settimana'),
  )
  help.href = '#/plan/week'

  function paint() {
    const food = readWish()
    const focused = document.activeElement?.closest<HTMLElement>('[data-slot]')?.dataset.slot
    dates.update(
      days.map((date) => ({
        date,
        meals: MEALS.filter((meal) => cardFor({ day: keyOf(date), meal })).length,
      })),
    )
    row.root.replaceChildren(
      ...days.map((date, ahead) => {
        const day = keyOf(date)
        const cards = MEALS.map((meal) => {
          const card = cardFor({ day, meal })
          const node = mealCard(meal, card, card && cautionOf(card, food), () => press({ day, meal }))
          node.dataset.slot = `${day} ${meal}`
          return el('li', '', node)
        })
        const name = el('h2', '', dayName(date, ahead))
        name.id = `day-${ahead}`
        const section = el('section', 'day', name, el('ul', 'meals', ...cards))
        section.setAttribute('aria-labelledby', name.id)
        return section
      }),
    )
    shop.hidden = !planned(shownWeek(week, kitchen.cards))
    help.hidden = !shop.hidden
    if (focused)
      row.root.querySelector<HTMLElement>(`[data-slot="${focused}"]`)?.focus({ preventScroll: true })
  }
  /** Midnight, or a phone woken the next morning: the day that has passed goes. */
  function look() {
    const now = new Date()
    if (keyOf(now) === keyOf(days[0] ?? now)) return
    days = daysFrom(now)
    week = theWeek()
    paint()
    row.jump(at())
    dates.mark(at())
  }
  const change = () => {
    week = theWeek()
    paint()
  }
  const clock = window.setInterval(look, MINUTE)
  const wake = () => {
    if (!document.hidden) look()
  }
  document.addEventListener('visibilitychange', wake)
  const forget = onWeek(change)

  const name = plannerName()
  const root = el(
    'main',
    'page planner',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', name)),
      dates.root,
      row.root,
      el('div', 'planner-foot', shop, help),
    ),
    head(name, glass(meLink())),
    actions.bar('week'),
  )
  paint()
  return {
    root,
    title: `${name} · Kucino`,
    attached() {
      row.settle()
      dates.mark(at())
    },
    /** Fresh recipes, or a change of what this person eats, may change what a card says. */
    refresh: () => modalOpen() || paint(),
    dispose() {
      clearInterval(clock)
      document.removeEventListener('visibilitychange', wake)
      forget()
      row.dispose()
    },
  }
}
