import { Check, CircleHelp, CookingPot, TriangleAlert } from 'lucide'
import type { Dish, Menu, Plan } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { deck } from '../home/deck.ts'
import { action, button, el, icon, local, t } from '../ui.ts'
import { fitLine, fitWord, peso } from './words.ts'

type Shown = { dish: Dish; card: RecipeCard }
type Options = {
  open: (card: RecipeCard, portions: string) => void
  /** The dish facing the person changed, by a swipe or by "Next dish". */
  turned: (dish: Dish) => void
}
const half = (count: number) => (Number.isInteger(count) ? String(count) : `${Math.floor(count) || ''}½`)
const GLYPH = { fits: Check, unsure: CircleHelp, over: TriangleAlert } as const

/** Up to five dishes on the turning counter, and what the one in front costs. */
export function dishes({ open, turned }: Options) {
  // The card already carries the name in view; this one is for screen readers, as the dish changes.
  const name = el('h2', 'sr')
  const fit = el('p', 'plan-fit')
  const makes = el('p', 'quiet')
  const count = el('span', 'plan-count')
  const facing = el('div', 'plan-facing', name, fit, makes)
  facing.setAttribute('aria-live', 'polite')
  const next = button('plain', null, () => go(at + 1), t('Next dish', 'Susunod na putahe', 'Prossimo piatto'))
  const see = action(t('See recipe', 'Tingnan ang resipe', 'Vedi ricetta'), CookingPot, () => {
    const front = shown[at]
    if (front) open(front.card, front.dish.portions)
  })
  const text = el('div', 'counter-text', facing, see, el('div', 'plan-next', next, count))
  const root = el('section', 'counter plan-dishes', text)
  let shown: Shown[] = []
  let at = 0
  let key = ''
  let budget = 0
  let eaters = 0
  let menu: Menu | null = null
  let current: ReturnType<typeof deck> | null = null
  function face(index: number, tell = true) {
    const front = shown[index]
    if (!front) return
    at = index
    const { dish, card } = front
    name.textContent = local(card.title)
    // With a menu for the day, the budget is spent by all of it, not by this dish alone.
    const basket = menu ?? dish
    const line = fitLine(basket, budget)
    const whole = t(`For the day: ${line}`, `Sa buong araw: ${line}`, `Per la giornata: ${line}`)
    fit.replaceChildren(icon(GLYPH[basket.fits], 17), el('span', '', menu ? whole : line))
    fit.dataset.fits = basket.fits
    const portions = t(
      `Cooks about ${half(dish.makes)} adult portions. You need ${half(eaters)}.`,
      `Mga ${half(dish.makes)} bahaging pangmatanda ang maluluto. ${half(eaters)} ang kailangan mo.`,
      `Circa ${half(dish.makes)} porzioni da adulto. Te ne servono ${half(eaters)}.`,
    )
    const estimate = t(
      'Kucino’s estimate: the recipe does not say how many it feeds.',
      'Tantiya ng Kucino: hindi sinasabi ng resipe kung ilan ang mapapakain.',
      'Stima di Kucino: la ricetta non dice per quanti è.',
    )
    makes.textContent = dish.guessed ? `${portions} ${estimate}` : portions
    count.textContent = `${index + 1} / ${shown.length}`
    facing.classList.remove('fresh')
    void facing.offsetWidth // Restarts the short fade for the new name.
    facing.classList.add('fresh')
    if (tell) turned(dish)
  }
  function go(index: number) {
    if (shown.length) current?.show(((index % shown.length) + shown.length) % shown.length)
  }
  return {
    root,
    go,
    /** The dish in front, if any. */
    front: () => shown[at]?.dish ?? null,
    step: (by: number) => go(at + by),
    /** `keep` leaves the dish in front where it is; without it the best one comes forward. */
    update(plan: Plan, cards: RecipeCard[], keep: boolean) {
      const before = keep ? shown[at]?.dish.recipeId : null
      menu = plan.menu
      shown = plan.dishes.flatMap((dish) => {
        const card = cards.find((c) => c.id === dish.recipeId && c.version === dish.version)
        return card ? [{ dish, card }] : []
      })
      budget = plan.request.budget?.amount_minor ?? 0
      eaters = plan.eaters
      root.hidden = !shown.length
      next.hidden = count.hidden = shown.length < 2
      // The counter is rebuilt only when what stands on it changed, so a new price does not spin it.
      const kept = shown.findIndex(({ dish }) => dish.recipeId === before)
      const start = Math.max(0, kept)
      const now = shown.map(({ dish }) => `${dish.recipeId}:${dish.total_minor}:${dish.fits}`).join() + start
      if (now !== key) {
        key = now
        current?.dispose()
        current?.root.remove()
        const prices = new Map(
          shown.map(({ dish, card }) => [card.id, `${peso(dish.total_minor)}, ${fitWord(dish.fits)}`]),
        )
        current = deck(
          shown.map(({ card }) => card),
          start,
          t('Dishes that suit your plan', 'Mga putaheng bagay sa plano mo', 'Piatti adatti al tuo piano'),
          (index) => face(index),
          (card) => open(card, shown.find((one) => one.card === card)?.dish.portions ?? ''),
          (card) => prices.get(card.id) ?? '',
        )
        root.prepend(current.root)
        if (root.isConnected) current.settle()
      }
      face(start, false)
    },
    settle: () => current?.settle(),
    dispose: () => current?.dispose(),
  }
}
