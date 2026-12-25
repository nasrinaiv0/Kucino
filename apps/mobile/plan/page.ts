import type { Dish, Meal, Plan, Provider } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { type Answer, ApiError, type Kitchen } from '../data.ts'
import { Ellipsis, Refresh, WifiOff } from '../icons.ts'
import { head } from '../shell/chrome.ts'
import { dock } from '../shell/dock.ts'
import { glass } from '../shell/material.ts'
import type { Page } from '../shell/page.ts'
import { action, announce, button, el, fill, icon, local, t, writing } from '../ui.ts'
import { brief } from './brief.ts'
import { allowed, askConsent, choice, decide, letRead, NAMES, offerOf } from './consent.ts'
import { day } from './day.ts'
import { dishes } from './dishes.ts'
import { placesOf, planForm, planStart } from './form.ts'
import { type Change, groceries } from './groceries.ts'
import { privacy } from './privacy.ts'
import { reply, type Said } from './reply.ts'
import { type Step, stepsOf } from './steps.ts'
import { type Choice, thread } from './thread.ts'
import { adopt, asRequest, fresh, keepWish, readWish, type Wish } from './wish.ts'

type Actions = {
  open: (card: RecipeCard, portions?: string) => void
  settings: () => void
  origin: (country: string) => string
}
/** Where the screen stands. Each state says what may be drawn, so none can be half of two. */
type Stage =
  | { status: 'asking' }
  | { status: 'loading'; before: Answer | null }
  | { status: 'ready'; answer: Answer }
  | { status: 'failed'; before: Answer | null }
/** A swipe through the dishes asks the server only once the counter rests. */
const SETTLE_MS = 320
const clock = (at: number) =>
  new Intl.DateTimeFormat(writing, { hour: 'numeric', minute: '2-digit' }).format(at)

export function planPage(kitchen: Kitchen, actions: Actions): Page {
  const title = t('What shall we cook?', 'Ano ang lulutuin natin?', 'Cosa cuciniamo?')
  let wish = readWish()
  let stage: Stage = { status: 'asking' }
  let pending: AbortController | null = null
  let timer = 0
  // A new question brings the best dish forward. A change to the list leaves the dish in front alone.
  let keep = false
  // The last answer and what it answered, so the reply can be said again when a choice changes.
  let told: { answer: Answer; said: Said } | null = null
  const named = (recipeId: string) => {
    const card = kitchen.cards.find(({ id }) => id === recipeId)
    return card ? local(card.title) : recipeId
  }
  const talk = thread()
  const places = placesOf(kitchen, actions.origin)
  const sentence = brief({ places, change: (next) => ask(next) })
  const row = dishes({ open: actions.open, turned })
  const meals = day({ title: named, pin })
  const shop = groceries({ cards: () => kitchen.cards, change: edit })
  const start = planStart(places, (next) => ask(next))
  const box = dock('plan', {
    ask: (text) => ask(wish, text),
    more: () => planForm(wish, places, (next) => ask(next)),
  })
  const note = el('p', 'plan-note')
  note.setAttribute('role', 'status')
  const waiting = el(
    'div',
    'plan-waiting',
    el('span', 'ghost card'),
    el('span', 'ghost line'),
    el('span', 'ghost line short'),
  )
  waiting.setAttribute('aria-hidden', 'true')
  const again = button(
    'plain',
    null,
    () => ask(wish),
    icon(Refresh, 16),
    el('span', '', t('Try again', 'Subukan muli', 'Riprova')),
  )
  const over = action(t('Start over', 'Magsimula muli', 'Ricomincia'), Refresh, restart, 'plain')
  /** Nothing goes to a model's company before this sheet is answered with "Allow". */
  const consent = (provider: Provider) =>
    askConsent(provider, (yes) => {
      decide(yes ? provider : 'no')
      if (yes)
        announce(
          fill(
            t(
              '{model} will read your next message.',
              'Babasahin ni {model} ang susunod mong mensahe.',
              '{model} leggerà il tuo prossimo messaggio.',
            ),
            NAMES[provider],
          ),
        )
      decided()
    })
  // The same note twice: under the form before the first answer, and at the foot after it.
  const first = privacy({ ask: consent, changed: decided })
  const foot = privacy({ ask: consent, changed: decided })
  const body = el('div', 'plan-body', row.root, waiting, meals.root)
  const side = el('div', 'plan-side', shop.root, el('footer', 'plan-foot', foot.root, over))
  const root = el(
    'main',
    'page plan',
    el(
      'div',
      'page-scroll',
      el('h1', 'plan-title', title),
      talk.root,
      start.root,
      first.root,
      sentence.root,
      note,
      el('div', 'plan-grid', body, side),
    ),
    head(
      title,
      glass(button('circle', t('Settings', 'Mga setting', 'Impostazioni'), actions.settings, icon(Ellipsis))),
    ),
    box.root,
  )
  const answerOf = (): Answer | null =>
    stage.status === 'ready' ? stage.answer : stage.status === 'asking' ? null : stage.before
  /** What the list shows: the day's menu once there is one, otherwise the dish in front. */
  function paint() {
    const answer = answerOf()
    const plan = answer?.plan ?? null
    const busy = stage.status === 'loading'
    root.dataset.stage = stage.status
    root.setAttribute('aria-busy', String(busy))
    start.root.hidden = first.root.hidden = stage.status !== 'asking'
    if (stage.status === 'asking') start.update(wish)
    first.update(told?.answer.plan ?? null)
    foot.update(plan)
    waiting.hidden = !(busy && !plan)
    sentence.update(wish, plan)
    if (plan) row.update(plan, kitchen.cards, keep)
    else row.root.hidden = true
    const front = plan ? row.front() : null
    if (plan) meals.update(plan, front)
    else meals.root.hidden = true
    if (plan) shop.update(plan.menu ?? front, plan, Boolean(plan.menu))
    else shop.root.hidden = true
    side.hidden = !plan || wish.budget === null
    const stale = answer?.old
      ? fill(
          t('Offline. Plan from {time}.', 'Offline. Plano noong {time}.', 'Offline. Piano delle {time}.'),
          { time: clock(answer.at) },
        )
      : ''
    const failed =
      stage.status === 'failed' ? t('No connection.', 'Walang koneksyon.', 'Nessuna connessione.') : ''
    note.replaceChildren(
      ...(stale ? [icon(WifiOff, 16), el('span', '', stale)] : failed ? [el('span', '', failed), again] : []),
    )
    note.hidden = !stale && !failed
  }
  /** Kucino's reply to the last answer, and under it what it offers to do next. */
  function tell() {
    if (!told) return
    const { answer, said } = told
    const { plan } = answer
    // A step asks the server, so an old copy shown while offline offers none.
    const steps: Choice[] = answer.old
      ? []
      : stepsOf(plan, wish).map((step) => ({
          label: step.label,
          take: () => ask(step.next, null, false, step),
        }))
    const offer = offerOf(plan)
    // Asked once, after a typed message, and never again once it has been answered either way.
    if (offer && said.typed && choice() === null)
      steps.push({ label: letRead(offer.provider), take: () => consent(offer.provider) })
    talk.say(said.typed ?? said.step?.label ?? null, reply(plan, said, named), steps)
  }
  function decided() {
    paint()
    tell()
  }
  function show(answer: Answer, said: Said) {
    const { plan } = answer
    wish = adopt(plan)
    keepWish(wish)
    stage = wish.budget === null ? { status: 'asking' } : { status: 'ready', answer }
    told = { answer, said }
    paint()
    if (plan.understood?.next) row.step(1)
    tell()
    if (said.typed || said.step) root.querySelector('.page-scroll')?.scrollTo({ top: 0, behavior: 'instant' })
  }
  /**
   * Asks the server. A newer question calls an older one off, so answers cannot arrive out of
   * order. `typed` is a line to read; `step` is a choice Kucino offered, which sends no text.
   */
  async function ask(next: Wish, typed: string | null = null, same = false, step: Step | null = null) {
    clearTimeout(timer)
    keep = same
    pending?.abort()
    const mine = new AbortController()
    pending = mine
    wish = next
    // A change made by hand to the menu is seen as it is made. One that follows a line or a step is said.
    const courses = typed || step ? (answerOf()?.plan.menu?.courses.length ?? 0) : 0
    stage = { status: 'loading', before: answerOf() }
    const asked = typed ?? step?.label
    if (asked) talk.say(asked, [])
    paint()
    try {
      const answer = await kitchen.plan(asRequest(next, typed ?? undefined, allowed()), mine.signal)
      if (!mine.signal.aborted) show(answer, { typed, step, courses })
      keep = true
    } catch (error) {
      if (mine.signal.aborted) return
      // A session that ended is handled by the app as a whole; here the plan simply waits.
      if (!(error instanceof ApiError) || error.status >= 500 || error.status === 400)
        console.warn('plan', error)
      stage = { status: 'failed', before: answerOf() }
      paint()
    }
  }
  /** With a menu chosen, the dish in front is the one for this meal, so the list is worked out again. */
  function turned(dish: Dish) {
    const plan = answerOf()?.plan
    if (!plan) return
    if (!plan.menu) {
      meals.update(plan, dish)
      shop.update(dish, plan, false)
      return
    }
    clearTimeout(timer)
    const menu = { ...wish.menu, [plan.meal]: dish.recipeId }
    timer = window.setTimeout(() => ask({ ...wish, menu }, null, true), SETTLE_MS)
  }
  function pin(meal: Meal, recipeId: string | null) {
    const plan: Plan | undefined = answerOf()?.plan
    const front = row.front()
    if (!plan || !front) return
    const menu = { ...wish.menu, [plan.meal]: front.recipeId }
    if (recipeId) menu[meal] = recipeId
    else delete menu[meal]
    // A menu of one meal is just that dish again.
    ask({ ...wish, menu: Object.keys(menu).length > 1 ? menu : {} }, null, true)
  }
  function edit({ ingredientId, home, price }: Change) {
    const kept = wish.home ?? answerOf()?.plan.request.home ?? []
    const prices = { ...wish.prices }
    if (price === null) delete prices[ingredientId]
    else if (price !== undefined) prices[ingredientId] = price
    const next =
      home === undefined
        ? kept
        : home
          ? [...new Set([...kept, ingredientId])]
          : kept.filter((id) => id !== ingredientId)
    ask({ ...wish, home: next, prices }, null, true)
  }
  function restart() {
    pending?.abort()
    wish = fresh()
    keepWish(wish)
    stage = { status: 'asking' }
    told = null
    talk.say(null, [])
    paint()
  }
  paint()
  return {
    root,
    title: `${t('AI Plan', 'AI Plan', 'Piano AI')} · Kucino`,
    attached() {
      if (wish.budget !== null) void ask(wish)
    },
    refresh() {
      const stale = stage.status === 'failed' || (stage.status === 'ready' && stage.answer.old)
      if (stale && !kitchen.disconnected) void ask(wish)
    },
    dispose() {
      clearTimeout(timer)
      pending?.abort()
      row.dispose()
      box.dispose()
    },
  }
}
