import type { Dish, Meal, Plan } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { type Answer, ApiError, type Kitchen } from '../data.ts'
import { Ellipsis, Refresh, WifiOff } from '../icons.ts'
import { dock } from '../shell/dock.ts'
import type { Page } from '../shell/page.ts'
import { action, button, el, icon, language, local, t } from '../ui.ts'
import { brief } from './brief.ts'
import { day } from './day.ts'
import { dishes } from './dishes.ts'
import { take } from './door.ts'
import { placesOf, planForm } from './form.ts'
import { type Change, groceries } from './groceries.ts'
import { thread } from './thread.ts'
import { adopt, asRequest, fresh, keepWish, readWish, type Wish } from './wish.ts'
import { reply } from './words.ts'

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
const EXAMPLES = () => [
  t(
    '500 for 2 adults and 1 child, dinner',
    '500 para sa 2 matanda at 1 bata, hapunan',
    '500 per 2 adulti e 1 bambino, cena',
  ),
  t(
    '1,500 for a family of 5, whole day',
    '1,500 para sa pamilyang 5, buong araw',
    '1.500 per una famiglia di 5, tutta la giornata',
  ),
  t('300 lunch for 2, no pork', '300 tanghalian para sa 2, walang baboy', '300 pranzo per 2, senza maiale'),
]
const greeting = () =>
  t(
    'Tell me your budget and who is eating. I will find dishes that fit and write the shopping list.',
    'Sabihin ang badyet mo at kung sino ang kakain. Hahanap ako ng kasyang putahe at isusulat ang listahan ng bibilhin.',
    'Dimmi il budget e chi mangia. Trovo i piatti che ci stanno e scrivo la lista della spesa.',
  )
const clock = (at: number) =>
  new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit' }).format(at)

export function planPage(kitchen: Kitchen, actions: Actions): Page {
  let wish = readWish()
  let stage: Stage = { status: 'asking' }
  let pending: AbortController | null = null
  let timer = 0
  // A new question brings the best dish forward. A change to the list leaves the dish in front alone.
  let keep = false
  const title = (recipeId: string) => {
    const card = kitchen.cards.find(({ id }) => id === recipeId)
    return card ? local(card.title) : recipeId
  }
  const talk = thread()
  const places = placesOf(kitchen, actions.origin)
  const sentence = brief({ places, change: (next) => ask(next) })
  const row = dishes({ open: actions.open, turned })
  const meals = day({ title, pin })
  const shop = groceries({ cards: () => kitchen.cards, change: edit })
  const box = dock('plan', {
    ask: (text) => ask(wish, text),
    more: () => planForm(wish, places, (next) => ask(next)),
  })
  const note = el('p', 'plan-note')
  note.setAttribute('role', 'status')
  const examples = el(
    'ul',
    'plan-examples',
    ...EXAMPLES().map((text) =>
      el(
        'li',
        '',
        button('plain', null, () => box.ask(text), text),
      ),
    ),
  )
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
  const how = el(
    'p',
    'quiet',
    t(
      'Kucino reads what you type with fixed rules and works out every amount itself. Your budget, household and what you avoid go to Kucino’s server for that and are not kept there. On this device they stay until you start over.',
      'Binabasa ng Kucino ang tina-type mo gamit ang mga takdang tuntunin at ito mismo ang nagkukuwenta. Ipinapadala sa server ng Kucino ang badyet, sambahayan at iniiwasan mo para roon at hindi itinatago roon. Nananatili ang mga ito sa device hanggang magsimula kang muli.',
      'Kucino legge ciò che scrivi con regole fisse e calcola da sé ogni importo. Budget, famiglia e cibi esclusi vanno al server di Kucino solo per questo e non vi restano. Su questo dispositivo restano finché non ricominci.',
    ),
  )
  const body = el('div', 'plan-body', row.root, waiting, meals.root)
  const side = el('div', 'plan-side', shop.root, el('footer', 'plan-foot', how, over))
  const root = el(
    'main',
    'page plan',
    el(
      'div',
      'page-scroll',
      el(
        'header',
        'bar',
        el('span', 'wordmark', 'Kucino'),
        button('circle', t('App options', 'Mga opsiyon', 'Opzioni app'), actions.settings, icon(Ellipsis)),
      ),
      el('h1', 'plan-title', t('What shall we cook?', 'Ano ang lulutuin natin?', 'Cosa cuciniamo?')),
      talk.root,
      examples,
      sentence.root,
      note,
      el('div', 'plan-grid', body, side),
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
    examples.hidden = stage.status !== 'asking'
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
      ? t(
          `You are offline. This is the plan from ${clock(answer.at)}; it will update when you are back.`,
          `Offline ka. Ito ang plano noong ${clock(answer.at)}; maa-update pagbalik mo.`,
          `Sei offline. Questo è il piano delle ${clock(answer.at)}; si aggiornerà al ritorno.`,
        )
      : ''
    const failed =
      stage.status === 'failed'
        ? t(
            'I could not reach the kitchen.',
            'Hindi ko naabot ang kusina.',
            'Non riesco a raggiungere la cucina.',
          )
        : ''
    note.replaceChildren(
      ...(stale ? [icon(WifiOff, 16), el('span', '', stale)] : failed ? [el('span', '', failed), again] : []),
    )
    note.hidden = !stale && !failed
  }
  function show(answer: Answer, typed: string | null) {
    const { plan } = answer
    wish = adopt(plan)
    keepWish(wish)
    stage = wish.budget === null ? { status: 'asking' } : { status: 'ready', answer }
    paint()
    if (plan.understood?.next) row.step(1)
    talk.say(typed, reply(plan, typed, title))
    if (typed) root.querySelector('.page-scroll')?.scrollTo({ top: 0, behavior: 'instant' })
  }
  /** Asks the server. A newer question calls an older one off, so answers cannot arrive out of order. */
  async function ask(next: Wish, typed: string | null = null, same = false) {
    clearTimeout(timer)
    keep = same
    pending?.abort()
    const mine = new AbortController()
    pending = mine
    wish = next
    stage = { status: 'loading', before: answerOf() }
    if (typed) talk.say(typed, [])
    paint()
    try {
      const answer = await kitchen.plan(asRequest(next, typed ?? undefined), mine.signal)
      if (!mine.signal.aborted) show(answer, typed)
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
    talk.say(null, [greeting()])
    paint()
  }
  talk.say(null, [greeting()])
  paint()
  return {
    root,
    title: `${t('AI Plan', 'AI Plan', 'Piano AI')} · Kucino`,
    attached() {
      const typed = take()
      if (typed) void ask(wish, typed)
      else if (wish.budget !== null) void ask(wish)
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
