import type { Dish, Meal, Plan, Provider } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { type Answer, ApiError, type Kitchen } from '../data.ts'
import { eats } from '../diet/choice.ts'
import { Refresh } from '../icons.ts'
import { head } from '../shell/chrome.ts'
import { dock } from '../shell/dock.ts'
import { glass } from '../shell/material.ts'
import { meLink } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { action, announce, el, fill, local, t } from '../ui.ts'
import { brief } from './brief.ts'
import { allowed, askConsent, choice, decide, letRead, NAMES, offerOf } from './consent.ts'
import { day } from './day.ts'
import { dishes } from './dishes.ts'
import { covers, type Food, foodIn } from './food.ts'
import { foodLine } from './food-line.ts'
import { placesOf, planForm, planStart, showDishes } from './form.ts'
import { type Change, edited, groceries } from './groceries.ts'
import { keepIn } from './keep.ts'
import { connection } from './note.ts'
import { privacy } from './privacy.ts'
import { leftOut, reply, type Said } from './reply.ts'
import { type Step, stepsOf } from './steps.ts'
import { type Choice, thread } from './thread.ts'
import { weekTalk } from './week.ts'
import { shopWindow } from './window.ts'
import { adopt, asRequest, fresh, keepWish, readWish, type Wish } from './wish.ts'

type Actions = {
  open: (card: RecipeCard, portions?: string) => void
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
/** What led to a question. At most one of these: a line to read, or a choice Kucino offered. */
type How = {
  typed?: string
  step?: Step
  /** Leaves the dish in front where it is. */
  same?: boolean
  /** Foods Kucino cannot check, which this person chose to go on without. */
  unchecked?: string[]
}

export function planPage(kitchen: Kitchen, actions: Actions, forWeek = false): Page {
  const title = t('What shall we cook?', 'Ano ang lulutuin natin?', 'Cosa cuciniamo?')
  let wish = readWish()
  let stage: Stage = { status: 'asking' }
  let pending: AbortController | null = null
  let timer = 0
  // A new question brings the best dish forward. A change to the list leaves the dish in front alone.
  let keep = false
  // The last answer and what it answered, so the reply can be said again when a choice changes.
  let told: { answer: Answer; said: Said } | null = null
  // The question on its way, or the last one, so that trying again asks the same thing.
  let asked: How = {}
  const named = (recipeId: string) => {
    const card = kitchen.cards.find(({ id }) => id === recipeId)
    return card ? local(card.title) : recipeId
  }
  const talk = thread()
  const places = placesOf(kitchen, actions.origin)
  const sentence = brief({ places, change: (next) => ask(next) })
  const row = dishes({ open: actions.open, turned, keep: keepMeal })
  const meals = day({ title: named, pin })
  const shop = groceries({ cards: () => kitchen.cards, change: edit })
  // What this person eats is one line: in the form before the first answer, under the sentence after.
  const eating = { cards: () => kitchen.cards, food: () => wish, change: eat }
  const before = foodLine(eating)
  const after = foodLine(eating)
  const start = planStart(
    places,
    before.root,
    (next) => ask({ ...next, ...foodIn(wish) }),
    // The budget of that form is for one meal, so it is not taken for the week.
    ({ adults, kids }) => {
      keepOnly({ ...wish, adults, kids })
      week.start()
    },
  )
  const week = weekTalk({
    kitchen,
    wish: () => wish,
    keep: keepOnly,
    say: talk.say,
    changed: paint,
    leave() {
      talk.say(null, [])
      paint()
      tell()
    },
  })
  const box = dock('plan', {
    ask: (typed) => ask(stage.status === 'asking' && !week.active() ? start.draft(wish) : wish, { typed }),
    more: () => (week.active() ? week.form() : planForm(wish, places, (next) => ask(next))),
  })
  const note = connection(() => ask(wish, asked))
  const display = shopWindow(kitchen, actions)
  const waiting = el(
    'div',
    'plan-waiting',
    el('span', 'ghost card'),
    el('span', 'ghost line'),
    el('span', 'ghost line short'),
  )
  waiting.setAttribute('aria-hidden', 'true')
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
      // Side by side where there is room (styles/desk.css): what is shown, and beside it the talk.
      el(
        'div',
        'plan-talking',
        el('h1', 'plan-title', title),
        talk.root,
        start.root,
        first.root,
        sentence.root,
        after.root,
        note.root,
      ),
      el('div', 'plan-show', display.root, week.root, el('div', 'plan-grid', body, side)),
    ),
    head(title, glass(meLink())),
    box.root,
  )
  const answerOf = (): Answer | null =>
    stage.status === 'ready' ? stage.answer : stage.status === 'asking' ? null : stage.before
  const list = (plan: Plan, front: Dish | null) =>
    shop.update(plan.menu ?? front, {
      ...plan,
      title: plan.menu
        ? t('Shopping for the day', 'Bibilhin sa buong araw', 'Spesa della giornata')
        : t('Shopping list', 'Listahan ng bibilhin', 'Lista della spesa'),
    })
  /** What the list shows: the day's menu once there is one, otherwise the dish in front. */
  function paint() {
    const answer = answerOf()
    const plan = answer?.plan ?? null
    const busy = stage.status === 'loading'
    root.dataset.stage = stage.status
    root.dataset.mode = week.active() ? 'week' : 'meal'
    week.paint()
    root.setAttribute('aria-busy', String(busy))
    start.root.hidden = first.root.hidden = stage.status !== 'asking'
    if (stage.status === 'asking') start.update(wish)
    before.update()
    after.update()
    after.root.hidden = wish.budget === null && !week.active()
    first.update(told?.answer.plan ?? null)
    foot.update(plan)
    waiting.hidden = !(busy && !plan)
    sentence.update(wish, plan)
    if (plan) row.update(plan, kitchen.cards, keep)
    else row.root.hidden = true
    const front = plan ? row.front() : null
    if (plan) meals.update(plan, front)
    else meals.root.hidden = true
    if (plan) list(plan, front)
    else shop.root.hidden = true
    side.hidden = !plan || wish.budget === null
    display.update(stage.status === 'asking' && !week.active())
    const failed = stage.status === 'failed'
    note.update({ old: answer?.old ? answer : null, failed, unread: failed && Boolean(asked.typed) })
  }
  /** Kucino's reply to the last answer, and under it what it offers to do next. */
  function tell() {
    if (!told) return
    if (week.active()) return
    const { answer, said } = told
    const { plan } = answer
    // A step asks the server, so an old copy shown while offline offers none.
    const steps: Choice[] = answer.old
      ? []
      : plan.unclear
        ? unplaced(plan)
        : stepsOf(plan, wish).map((step) => ({ label: step.label, take: () => ask(step.next, { step }) }))
    const offer = offerOf(plan)
    // Asked once, after a typed message, and never again once it has been answered either way.
    if (offer && said.typed && choice() === null)
      steps.push({ label: letRead(offer.provider), take: () => consent(offer.provider) })
    if (!answer.old && !plan.unclear)
      steps.push({ label: t('Whole week', 'Buong linggo', 'Tutta la settimana'), take: () => week.start() })
    talk.say(said.typed ?? said.step?.label ?? null, reply(plan, said, named), steps)
  }
  /** An allergy nobody could place: choose one that Kucino knows, or say to go on without. */
  function unplaced({ understood }: Plan): Choice[] {
    const unchecked = understood?.unknown?.filter(Boolean) ?? []
    return [
      { label: t('Choose allergies', 'Pumili ng allergy', 'Scegli le allergie'), take: after.open },
      ...(unchecked.length && wish.budget !== null
        ? [{ label: showDishes(), take: () => ask(wish, { unchecked }) }]
        : []),
    ]
  }
  /** A typed line is about the week if it says so, or names no meal or day while one is shown. */
  function aboutWeek({ understood: read }: Plan) {
    if (read?.week) return true
    return week.active() && !read?.day && !read?.next && (!read?.meal || read.meal === 'snack')
  }
  function keepOnly(next: Wish) {
    wish = next
    keepWish(wish)
  }
  function decided() {
    paint()
    tell()
  }
  function show(answer: Answer, said: Said) {
    const { plan } = answer
    // An old copy says what was eaten then. What is left out now stands.
    wish = answer.old ? { ...adopt(plan), ...foodIn(wish) } : adopt(plan)
    keepWish(wish)
    stage = wish.budget === null ? { status: 'asking' } : { status: 'ready', answer }
    told = { answer, said }
    paint()
    if (plan.understood?.next) row.step(1)
    tell()
    if (said.typed || said.step)
      for (const box of root.querySelectorAll('.page-scroll, .plan-talking, .plan-show'))
        box.scrollTo({ top: 0, behavior: 'instant' })
  }
  /**
   * Asks the server. A newer question calls an older one off, so answers cannot arrive out of
   * order. Only `typed` sends text.
   */
  async function ask(next: Wish, how: How = {}) {
    const { typed, step, same = false, unchecked = [] } = how
    clearTimeout(timer)
    keep = same
    asked = how
    pending?.abort()
    const mine = new AbortController()
    pending = mine
    wish = next
    // Kept at once: an allergy just set must be there even if no answer ever comes.
    keepWish(wish)
    // A change made by hand to the menu is seen as it is made. One that follows a line or a step is said.
    const courses = typed || step ? (answerOf()?.plan.menu?.courses.length ?? 0) : 0
    const shown = answerOf()
    const resting: Stage = shown ? { status: 'ready', answer: shown } : { status: 'asking' }
    // Dishes that may hold what must now be left out are taken off the screen first.
    stage = {
      status: 'loading',
      before: shown && covers(shown.plan, { ...next, diet: eats() }) ? shown : null,
    }
    const words = typed ?? step?.label
    if (words) talk.say(words, [])
    paint()
    try {
      const answer = await kitchen.plan(asRequest(next, typed, allowed()), mine.signal)
      if (mine.signal.aborted) return
      const said = { typed: typed ?? null, step: step ?? null, courses, unchecked }
      const { plan } = answer
      if (typed && !plan.unclear && aboutWeek(plan)) {
        stage = resting
        week.heard(plan, { you: typed, lines: leftOut(plan, said) })
      } else {
        // One meal was named, or an allergy that must be settled first.
        if (week.active()) week.close()
        show(answer, said)
      }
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
      list(plan, dish)
      return
    }
    clearTimeout(timer)
    const menu = { ...wish.menu, [plan.meal]: dish.recipeId }
    timer = window.setTimeout(() => ask({ ...wish, menu }, { same: true }), SETTLE_MS)
  }
  function pin(meal: Meal, recipeId: string | null) {
    const plan: Plan | undefined = answerOf()?.plan
    const front = row.front()
    if (!plan || !front) return
    const menu = { ...wish.menu, [plan.meal]: front.recipeId }
    if (recipeId) menu[meal] = recipeId
    else delete menu[meal]
    // A menu of one meal is just that dish again.
    ask({ ...wish, menu: Object.keys(menu).length > 1 ? menu : {} }, { same: true })
  }
  function keepMeal() {
    const plan = answerOf()?.plan
    const front = row.front()
    if (!plan || !front) return
    const chosen = plan.menu?.courses ?? []
    keepIn(
      {
        ...Object.fromEntries(chosen.map(({ meal, recipeId }) => [meal, recipeId])),
        [plan.meal]: front.recipeId,
      },
      named,
    )
  }
  function edit(change: Change) {
    ask({ ...wish, ...edited(wish, answerOf()?.plan.request.home ?? [], change) }, { same: true })
  }
  function eat(next: Food) {
    if (week.active()) {
      keepOnly({ ...wish, ...next })
      after.update()
      return week.again()
    }
    // Cheapest first pays no heed to favourites or macros, so asking for either ends it.
    const wanted = next.balance !== wish.balance || next.like.length > wish.like.length
    const sort = wanted && wish.sort === 'cheapest' ? 'value' : wish.sort
    if (stage.status !== 'asking') return void ask({ ...wish, ...next, sort })
    // Nothing has been asked for yet, so what was tapped so far stays as it is.
    wish = { ...wish, ...next }
    keepWish(wish)
    before.update()
    // A question about an allergy has been answered by choosing one.
    if (told?.answer.plan.unclear) told = null
    if (!told) talk.say(null, [])
  }
  function restart() {
    pending?.abort()
    wish = fresh(wish)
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
      display.settle()
      if (week.active()) return week.resume()
      if (forWeek) return week.start()
      if (wish.budget !== null) void ask(wish)
    },
    refresh() {
      if (week.active()) return week.refresh()
      const stale = stage.status === 'failed' || (stage.status === 'ready' && stage.answer.old)
      if (stale && !kitchen.disconnected) void ask(wish, asked)
    },
    dispose() {
      clearTimeout(timer)
      pending?.abort()
      week.dispose()
      row.dispose()
      display.dispose()
      box.dispose()
    },
  }
}
