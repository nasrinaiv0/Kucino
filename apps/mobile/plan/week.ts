/**
 * A whole week in the chat: the server chooses the open meals, a tap changes any of them, and
 * nothing reaches the planner before "Save to planner". What was changed by hand is never
 * chosen again. The week lasts as long as the app is open, so a look at a recipe keeps it.
 */

import { DAILY, type Meal, type Plan, type Week } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { daysFull, firstDays } from '../account/door.ts'
import { ApiError, type Kitchen, type WeekAnswer } from '../data.ts'
import { cautionOf } from '../facts/caution.ts'
import { CalendarHeart, ChevronDown, Refresh } from '../icons.ts'
import { chosenMeat } from '../meats/choice.ts'
import { gather } from '../meats/family.ts'
import { announce, button, el, fill, icon, t } from '../ui.ts'
import { weekRequest } from '../week/ask.ts'
import {
  caughtUp,
  type Dated,
  daysFrom,
  fromOrder,
  inOrder,
  keyOf,
  planned,
  sameDays,
  withMeal,
} from '../week/days.ts'
import { dayName } from '../week/names.ts'
import { chooseDish } from '../week/picker.ts'
import { shownWeek, withHidden } from '../week/shown.ts'
import { keepWeek, theWeek } from '../week/store.ts'
import { saveToPlanner } from './keep.ts'
import { connection } from './note.ts'
import { type Spend, weekForm } from './people.ts'
import type { Choice } from './thread.ts'
import { weekTable } from './week-table.ts'
import { adopt, asRequest, BUDGET, type Wish } from './wish.ts'
import { count, mealIn, people, peso, priced } from './words.ts'

type Host = {
  kitchen: Kitchen
  wish: () => Wish
  /** Keeps what was learned about the people and what they eat. */
  keep: (wish: Wish) => void
  say: (you: string | null, lines: string[], choices: Choice[]) => void
  /** The week came or went, so the page shows other parts. */
  changed: () => void
  /** Back to choosing for one meal. */
  leave: () => void
}
type Draft = {
  /** The planner, and what was changed here by hand. The server never touches these. */
  mine: Dated
  /** All of it, with what the server chose. */
  shown: Dated
  /** The planner as it was when this week began. */
  base: Dated
  meals: Meal[]
  /** For the whole week, in centavos. One named for a single meal does not count. */
  budget: number | null
}
/** What to say with an answer: the person's words, and lines that belong to them. */
type Told = { you: string | null; lines: string[] }
const QUIET: Told = { you: null, lines: [] }
let draft: Draft | null = null

export const wholeWeek = () =>
  t('Plan my whole week', 'Planuhin ang buong linggo ko', 'Pianifica la mia settimana')
const idsOf = ({ request, days }: Week) =>
  request.days.map((menu, at) => ({
    ...menu,
    ...Object.fromEntries(Object.entries(days[at] ?? {}).map(([meal, dish]) => [meal, dish.recipeId])),
  }))

export function weekTalk({ kitchen, wish, keep, say, changed, leave }: Host) {
  const keptWeek = () => shownWeek(theWeek(), kitchen.cards)
  let answer: WeekAnswer | null = null
  let pending: AbortController | null = null
  let failed = false
  let told = QUIET
  /** What to ask again after a lost connection. */
  let retry = () => again()

  const find = (id: string | undefined): RecipeCard | null =>
    kitchen.cards.find((card) => card.id === id) ?? null
  const who = el('span', '')
  const change = button('say', null, form, who, icon(ChevronDown, 14))
  const note = connection(() => retry())
  const table = el('div', 'week-hold')
  const cost = el('p', 'week-cost')
  const save = button('primary', null, finish, icon(CalendarHeart, 20), el('span', ''))
  const back = button(
    'plain',
    null,
    close,
    icon(Refresh, 16),
    t('Just one meal', 'Isang kainan lang', 'Solo un pasto'),
  )
  const root = el('section', 'plan-week', change, note.root, table, cost, save, back)
  root.hidden = true

  function form() {
    if (!draft) return
    const { adults, kids } = wish()
    const total = answer?.week.shop?.total_minor
    // Whole steps, so the plus and the minus land on round amounts.
    const near = total ? Math.ceil(total / BUDGET.step) * BUDGET.step : BUDGET.least
    weekForm({ adults, kids, budget: draft.budget }, near, (next: Spend) => {
      if (!draft) return
      keep({ ...wish(), adults: next.adults, kids: next.kids })
      draft.budget = next.budget
      again()
    })
  }
  const saved = () => t('Saved to your planner.', 'Na-save sa planner mo.', 'Salvato nella tua settimana.')
  function toPlanner() {
    draft = null
    location.hash = '#/planner'
  }
  function put(week: Dated) {
    keepWeek(week)
    announce(saved())
    toPlanner()
  }
  function finish() {
    if (!draft) return
    if (!sameDays(draft.shown, keptWeek())) {
      const before = theWeek()
      const after = withHidden(draft.shown, before, kitchen.cards)
      if (daysFull(before, after)) {
        const first = () => put(firstDays(before, after))
        void import('../account/limit.ts').then((one) => one.daysLimit(first))
        return
      }
      return put(after)
    }
    toPlanner()
  }
  function close() {
    pending?.abort()
    draft = null
    answer = null
    root.hidden = true
    leave()
  }
  function press(day: number, meal: Meal) {
    const date = daysFrom(new Date())[day]
    if (!draft || !date) return
    const key = keyOf(date)
    chooseDish({
      cards: gather(kitchen.cards, chosenMeat()),
      meal,
      title: fill(t('{day}, {meal}', '{day}, {meal}', '{day}, {meal}'), {
        day: dayName(date, day),
        meal: mealIn(meal),
      }),
      food: wish(),
      now: draft.shown[key]?.[meal] ?? null,
      choose(id) {
        if (!draft) return
        draft.mine = withMeal(draft.mine, key, meal, id)
        draft.shown = withMeal(draft.shown, key, meal, id)
        paint()
        root.querySelector<HTMLElement>(`[data-cell="${day} ${meal}"]`)?.focus({ preventScroll: true })
        // Only priced: every other dish stays as it is.
        void ask([], QUIET, draft.shown)
      },
    })
  }

  function paint() {
    root.hidden = !draft
    if (!draft) return
    const { shown, meals, budget } = draft
    const busy = pending !== null
    const food = wish()
    root.setAttribute('aria-busy', String(busy))
    who.textContent = [
      fill(t('For {who}', 'Para sa {who}', 'Per {who}'), { who: people(food.adults, food.kids) }),
      ...(budget === null ? [] : [peso(budget, true)]),
    ].join(' · ')
    note.update({ old: answer?.old ? answer : null, failed, unread: failed && Boolean(told.you) })
    const dates = daysFrom(new Date())
    table.replaceChildren(
      weekTable({
        dates,
        meals,
        waiting: busy,
        at(day, meal) {
          const date = dates[day]
          const card = date ? find(shown[keyOf(date)]?.[meal]) : null
          return { card, caution: card && cautionOf(card, food) }
        },
        press,
      }),
    )
    const shop = answer?.week.shop
    cost.hidden = !shop
    if (shop)
      cost.textContent = fill(t('Shopping: about {price}', 'Pamimili: mga {price}', 'Spesa: circa {price}'), {
        price: priced(shop.total_minor, shop.fits ?? (shop.unpriced ? 'unsure' : 'fits')),
      })
    const kept = sameDays(shown, keptWeek())
    save.hidden = !planned(shown) || (busy && kept)
    save.lastElementChild?.replaceChildren(
      kept ? t('Open planner', 'Buksan ang planner', 'Apri la settimana') : saveToPlanner(),
    )
  }
  function choices(): Choice[] {
    if (!draft || !answer || answer.old) return []
    const { week } = answer
    const next: Choice[] = []
    if (week.raise) {
      const amount = week.raise.amount_minor
      next.push({
        label: fill(t('Raise to {budget}', 'Itaas sa {budget}', 'Porta a {budget}'), {
          budget: peso(amount, true),
        }),
        take() {
          if (draft) draft.budget = amount
          again()
        },
      })
    }
    if (!draft.meals.includes('snack'))
      next.push({
        label: t('Add snacks', 'Magdagdag ng meryenda', 'Aggiungi spuntini'),
        take() {
          if (!draft) return
          draft.meals = [...draft.meals, 'snack']
          void ask(['snack'], QUIET, draft.shown)
        },
      })
    if (planned(draft.mine))
      next.push({
        label: t('All new dishes', 'Bagong mga putahe lahat', 'Tutti piatti nuovi'),
        take() {
          if (draft) draft.mine = {}
          again()
        },
      })
    return next
  }
  function lines({ request, open, shop }: Week) {
    const budget = request.budget?.amount_minor
    const over = shop?.fits === 'over' && budget
    return [
      ...told.lines,
      t(
        'Your week. Tap to change.',
        'Ang linggo mo. Pindutin para palitan.',
        'La tua settimana. Tocca per cambiare.',
      ),
      ...(over
        ? [
            fill(t('It does not fit {budget}.', 'Hindi kasya sa {budget}.', 'Non rientra in {budget}.'), {
              budget: peso(budget, true),
            }),
          ]
        : []),
      ...(open
        ? [fill(t('Still open: {n}', 'Bakante pa: {n}', 'Ancora liberi: {n}'), { n: count(open) })]
        : []),
    ]
  }
  /** Fills what is open in `days`, or with nothing to fill only works out the shopping. */
  async function ask(meals: readonly Meal[], said: Told, days: Dated) {
    if (!draft) return
    pending?.abort()
    const mine = new AbortController()
    pending = mine
    failed = false
    told = said
    retry = () => void ask(meals, said, days)
    paint()
    try {
      const menus = inOrder(days, new Date())
      const wanted = weekRequest(asRequest(wish()), { days: menus, fill: meals, budget: draft.budget })
      const next = await kitchen.week(wanted, mine.signal)
      if (mine.signal.aborted || !draft) return
      answer = next
      draft.shown = fromOrder(idsOf(next.week), new Date())
      pending = null
      paint()
      say(said.you, lines(next.week), choices())
    } catch (error) {
      if (mine.signal.aborted) return
      if (error instanceof ApiError) console.warn('week', error)
      pending = null
      failed = true
      paint()
    }
  }
  /** Chooses the open meals once more, for other people, foods or another budget. */
  function again(said: Told = QUIET) {
    if (!draft) return
    // Only what is certain stays in sight while the rest is chosen.
    draft.shown = draft.mine
    answer = null
    void ask(draft.meals, said, draft.mine)
  }
  return {
    root,
    active: () => draft !== null,
    form,
    again,
    close,
    paint,
    /** Begins a week, or goes on with the one on the screen. */
    start(said: Told = { you: wholeWeek(), lines: [] }) {
      const base = keptWeek()
      draft ??= { mine: base, shown: base, base, meals: [...DAILY], budget: null }
      changed()
      again(said)
    },
    /** Back from another page. Meals changed there count here as well. */
    resume() {
      if (!draft) return
      const saved = keptWeek()
      const { base, mine, shown } = draft
      draft = {
        ...draft,
        base: saved,
        mine: caughtUp(mine, base, saved),
        shown: caughtUp(shown, base, saved),
      }
      void ask([], QUIET, draft.shown)
    },
    /** A typed line that is about the week: who eats, what is left out, or what it may cost. */
    heard(plan: Plan, said: Told) {
      const before = wish()
      const { meal, menu, budget } = before
      keep({ ...adopt(plan), meal, menu, budget })
      const base = keptWeek()
      const read = plan.understood
      draft ??= { mine: base, shown: base, base, meals: [...DAILY], budget: null }
      if (read?.budget !== undefined) draft.budget = plan.request.budget?.amount_minor ?? null
      if (read?.meal === 'snack') draft.meals = [...new Set<Meal>([...draft.meals, 'snack'])]
      changed()
      again(said)
    },
    refresh() {
      if (draft && (failed || answer?.old) && !kitchen.disconnected) retry()
      else paint()
    },
    dispose: () => pending?.abort(),
  }
}
