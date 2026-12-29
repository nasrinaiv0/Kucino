import type { Dish, Menu, Plan } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { deck } from '../home/deck.ts'
import { CalendarHeart, Check, CookingPot, Help, Warning } from '../icons.ts'
import { onRoom, panes } from '../shell/room.ts'
import { action, append, button, el, fill, icon, local, t } from '../ui.ts'
import { likedLine, macroLines } from './facing.ts'
import { saveToPlanner } from './keep.ts'
import { liveTable } from './live.ts'
import { type Find, shownIn } from './pictures.ts'
import { count as figure, fitLine, people, priced } from './words.ts'

type Shown = { dish: Dish; card: RecipeCard }
type Options = {
  kitchen: Kitchen
  open: (card: RecipeCard, portions: string) => void
  /** The dish facing the person changed, by a swipe or by "Next dish". */
  turned: (dish: Dish) => void
  /** Puts the dish in front, or the whole menu, in the planner. */
  keep: () => void
}
const GLYPH = { fits: Check, unsure: Help, over: Warning } as const

/** Up to five dishes on the turning counter, and what the one in front costs. */
export function dishes({ kitchen, open, turned, keep: save }: Options) {
  // A card on the counter carries the name in view. Then this one is only read aloud (plan.css).
  const name = el('h2', 'dish-name')
  const fit = el('p', 'plan-fit')
  const makes = el('p', 'quiet')
  const count = el('span', 'plan-count')
  const wishes = el('div', 'plan-wishes')
  const facing = el('div', 'plan-facing', name, fit, makes, wishes)
  facing.setAttribute('aria-live', 'polite')
  const next = button('plain', null, () => go(at + 1), t('Next dish', 'Susunod na putahe', 'Prossimo piatto'))
  const see = action(t('See recipe', 'Tingnan ang resipe', 'Vedi ricetta'), CookingPot, () => {
    const front = shown[at]
    if (front) open(front.card, front.dish.portions)
  })
  const kept = button('plain', null, save, icon(CalendarHeart, 20), saveToPlanner())
  const text = el(
    'div',
    'counter-text',
    facing,
    see,
    el('div', 'plan-next', kept, el('span', 'plan-turn', next, count)),
  )
  const root = el('section', 'counter plan-dishes', text)
  let shown: Shown[] = []
  let at = 0
  let key = ''
  let eaters = 0
  let who = ''
  let menu: Menu | null = null
  let find: Find = () => null
  let balance = false
  let current: {
    root: HTMLElement
    settle?: () => void
    show: (index: number) => void
    dispose: () => void
  } | null = null
  /** Set once the 3D could not be had, so that the pictures stand in for it from then on. */
  let flat = false
  let again = () => {}
  // The window was opened or folded: the counter turns into the table, or back.
  const quiet = onRoom(() => {
    key = ''
    again()
  })
  function face(index: number, tell = true) {
    const front = shown[index]
    if (!front) return
    at = index
    const { dish, card } = front
    name.textContent = local(card.title)
    // With a menu for the day, the budget is spent by all of it, not by this dish alone.
    const basket = menu ?? dish
    const line = fitLine(basket)
    const whole = fill(t('For the day: {line}', 'Sa buong araw: {line}', 'Per la giornata: {line}'), { line })
    fit.replaceChildren(icon(GLYPH[basket.fits], 17), el('span', '', menu ? whole : line))
    fit.dataset.fits = basket.fits
    // What the recipe feeds is Kucino's estimate where its author did not say.
    const enough = dish.makes >= eaters
    makes.textContent = fill(
      enough
        ? dish.guessed
          ? t(
              'Enough for {who}, we think',
              'Kasya sa {who}, sa tantiya namin',
              'Basta per {who}, secondo noi',
            )
          : t('Enough for {who}', 'Kasya sa {who}', 'Basta per {who}')
        : t('A little less than {who} need', 'Medyo kulang para sa {who}', 'Un po’ poco per {who}'),
      { who },
    )
    wishes.replaceChildren()
    append(wishes, likedLine(dish, find), balance && macroLines((menu ?? dish).macros ?? null, Boolean(menu)))
    count.textContent = fill(t('{n} / {total}', '{n} / {total}', '{n} / {total}'), {
      n: figure(index + 1),
      total: figure(shown.length),
    })
    facing.classList.remove('fresh')
    void facing.offsetWidth // Restarts the short fade for the new name.
    facing.classList.add('fresh')
    if (tell) turned(dish)
  }
  function go(index: number) {
    if (shown.length) current?.show(((index % shown.length) + shown.length) % shown.length)
  }
  function table(cards: RecipeCard[], start: number) {
    const live = liveTable(kitchen, {
      turned: (index) => face(index),
      failed() {
        flat = true
        key = ''
        again()
      },
    })
    live.show(cards, start)
    return {
      root: live.root,
      dispose: live.dispose,
      show(index: number) {
        live.go(index)
        face(index)
      },
    }
  }
  return {
    root,
    go,
    /** The dish in front, if any. */
    front: () => shown[at]?.dish ?? null,
    step: (by: number) => go(at + by),
    /** `keep` leaves the dish in front where it is; without it the best one comes forward. */
    update(plan: Plan, cards: RecipeCard[], keep: boolean) {
      again = () => this.update(plan, cards, true)
      const before = keep ? shown[at]?.dish.recipeId : null
      menu = plan.menu
      find = shownIn(cards)
      balance = plan.request.balance === true
      shown = plan.dishes.flatMap((dish) => {
        const card = cards.find((c) => c.id === dish.recipeId && c.version === dish.version)
        return card ? [{ dish, card }] : []
      })
      eaters = plan.eaters
      who = people(plan.request.adults, plan.request.kids)
      root.hidden = !shown.length
      next.hidden = count.hidden = shown.length < 2
      // The counter is rebuilt only when what stands on it changed, so a new price does not spin it.
      const start = Math.max(
        0,
        shown.findIndex(({ dish }) => dish.recipeId === before),
      )
      const now = shown.map(({ dish }) => `${dish.recipeId}:${dish.total_minor}:${dish.fits}`).join() + start
      if (now !== key) {
        key = now
        current?.dispose()
        current?.root.remove()
        const prices = new Map(shown.map(({ dish, card }) => [card.id, priced(dish.total_minor, dish.fits)]))
        const cards = shown.map(({ card }) => card)
        const small = deck.bind(
          null,
          cards,
          start,
          t('Dishes that suit your plan', 'Mga putaheng bagay sa plano mo', 'Piatti adatti al tuo piano'),
          (index) => face(index),
          (card) => open(card, shown.find((one) => one.card === card)?.dish.portions ?? ''),
          (card) => prices.get(card.id) ?? '',
        )
        current = panes() === 2 && !flat ? table(cards, start) : small()
        root.prepend(current.root)
        if (root.isConnected) current.settle?.()
      }
      face(start, false)
    },
    settle: () => current?.settle?.(),
    dispose() {
      quiet()
      current?.dispose()
    },
  }
}
