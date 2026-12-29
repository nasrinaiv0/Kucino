import type { Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'
import { ACCOUNT, theDoor } from './account/door.ts'
import { quantityLabel } from './amounts.ts'
import { chefById, chefPath } from './chefs/chefs.ts'
import { chefPage, chefsPage } from './chefs/pages.ts'
import { Kitchen } from './data.ts'
import { Detail, origin } from './detail.ts'
import { type Ask, type Asked, askFirst, askOne } from './diet/ask.ts'
import { eats } from './diet/choice.ts'
import { explorePage } from './explore/explore.ts'
import { shelves } from './explore/facets.ts'
import { withExpert } from './facts/danger.ts'
import { startGuide } from './guide.ts'
import { homePage } from './home/home.ts'
import { BookOpen, Refresh } from './icons.ts'
import { welcome } from './intro/index.ts'
import { readingAt, readingPage } from './legal/page.ts'
import { chosenMeat, rememberMeat } from './meats/choice.ts'
import { familyOf, gather, type Meat, standIn, versionsOf } from './meats/family.ts'
import { bookAt, bookPath } from './menu/books.ts'
import type { Soon } from './menu/dishes.ts'
import { comingSoon, everyDish } from './menu/load.ts'
import { soonPage } from './menu/page.ts'
import { bookName, bookPage, splitter } from './menu/table.ts'
import { gate } from './plans/gate.ts'
import { onPlans, partOn, recallPlans } from './plans/state.ts'
import { profilePage } from './profile/page.ts'
import { LOST } from './settings/owed.ts'
import { againName, opensOnline } from './settings/words.ts'
import { applyAccent } from './shell/accent.ts'
import type { Way } from './shell/back.ts'
import { chrome } from './shell/chrome.ts'
import { followCloud } from './shell/cloud.ts'
import { curtainUp } from './shell/curtain.ts'
import { dock } from './shell/dock.ts'
import { feel } from './shell/haptics.ts'
import { isBeside, ME, meName, noteBehind, stepBack } from './shell/me.ts'
import { morph, settle } from './shell/morph.ts'
import { judgePace } from './shell/pace.ts'
import type { Page } from './shell/page.ts'
import { applyPalette } from './shell/palette.ts'
import { markParts, partGone } from './shell/parts.ts'
import { followPhone } from './shell/phone.ts'
import { onRoom, panes } from './shell/room.ts'
import { plannerName, type Tab } from './shell/tabs.ts'
import { action, dismissSheet, el, local, modalOpen, speak, stored, t, tongue } from './ui.ts'
import { weekPage } from './week/page.ts'

const app = document.querySelector('#app') as HTMLElement
const kitchen = new Kitchen()
let active: Detail | null = null
let revision = 0
let current: RecipeCard | null = null
let screen: Page | null = null
let lastChef: string | null = null
let lastDish: string | null = null
/** The chef or the planner that led to the dish on screen, so that the way back leads there again. */
let through: Way | null = null
let shownAt = ''
/** Whether a first page has been asked for. */
let opened = false
/** The page "Me" was opened from, as it was left. A recipe is made again, so it says what it showed. */
type Left = {
  address: string
  through: Way | null
  meat: Meat | null
  portions?: string | undefined
  top?: number
}
let left: Left | null = null
/** Whether "Me" or the settings are on the screen. */
let beside = false
/** Whether the page a settings page was opened from lies right behind it in the history. */
let stepped = false
// Coming back to a page returns to where it was left.
const places = new Map<string, number>()
const EXPLORE = '#/explore'
const excluded = new Set<string>()
const recipes = () => t('Recipes', 'Mga resipe', 'Ricette')
/** Home has two addresses, and is one place. */
const here = () => location.hash || '#/'
const recipeUrl = (card: RecipeCard) => `#/recipe/${card.id}/${card.version}`
const spoken = el('p', 'sr')
spoken.setAttribute('role', 'status')
/** Each dish once, in the version this person cooks, without anything they avoid. */
const shelf = () =>
  gather(
    kitchen.cards.filter((c) => !c.ingredients.some((i) => excluded.has(i.ingredientId))),
    chosenMeat(),
  )
// The dishes either side of this one, in collection order, honouring ingredient filters.
function surroundings(card: RecipeCard, arrival: number) {
  const family = familyOf(card.id)
  const same = (c: RecipeCard) => familyOf(c.id) === family
  const pool = shelf().some(same) ? shelf() : gather(kitchen.cards, chosenMeat())
  // The version on screen stands in for its dish, whichever one is remembered.
  const cards = pool.map((c) => (same(c) ? card : c))
  const index = Math.max(
    0,
    cards.findIndex((c) => c.id === card.id),
  )
  const at = (delta: number) =>
    cards.length > 1 ? (cards[(index + delta + cards.length) % cards.length] ?? null) : null
  return { previous: at(-1), next: at(1), index, total: cards.length, arrival }
}
function step(delta: number) {
  if (!current || modalOpen()) return
  const around = surroundings(current, delta)
  const card = delta > 0 ? around.next : around.previous
  if (!card) return
  const focused = document.activeElement?.classList.contains('peek')
  // Browsing sideways replaces the address, so Back still leaves in one step.
  history.replaceState(null, '', recipeUrl(card))
  void route(undefined, delta).then(() => {
    if (current?.id !== card.id) return
    spoken.textContent = local(card.title)
    if (focused) active?.focusPeek(delta)
  })
}
/** Remembers the meat, and shows the dish on screen cooked with it. */
function swap(meat: Meat, portions?: string) {
  rememberMeat(meat)
  const version = active && current && versionsOf(kitchen.cards, current.id).find((v) => v.meat === meat)
  if (!version) {
    void route()
    return
  }
  history.replaceState(null, '', recipeUrl(version.card))
  void route(portions).then(() => {
    if (current?.id !== version.card.id) return
    spoken.textContent = local(version.card.title)
    active?.focusSwap()
  })
}
/** The app has not opened yet: no dish has reached this device. It opens by itself once one does. */
let unopened = false
function failure() {
  unopened = kitchen.every.length === 0
  active?.dispose()
  active = null
  screen?.dispose?.()
  screen = null
  app.replaceChildren(
    el(
      'main',
      'launch',
      el('h1', '', 'Kucino'),
      el(
        'p',
        '',
        // Erased in another tab: this one is told why it is empty, not that something failed.
        kitchen.erasedElsewhere
          ? t(
              'Your data was erased on this device.',
              'Nabura ang datos mo sa device na ito.',
              'I tuoi dati sono stati cancellati su questo dispositivo.',
            )
          : // Nothing is wrong with the app: it has no dish to show until it reaches Kucino.
            unopened && !navigator.onLine
            ? opensOnline()
            : t(
                'This did not open. Try again.',
                'Hindi ito nabuksan. Subukan muli.',
                'Non si è aperta. Riprova.',
              ),
      ),
      kitchen.erasedElsewhere
        ? action(againName(), Refresh, () => {
            history.replaceState(null, '', '#/')
            location.reload()
          })
        : action(t('Try again', 'Subukan muli', 'Riprova'), Refresh, () => location.reload()),
      kitchen.cards.length > 0 && action(recipes(), BookOpen, browse, 'secondary'),
    ),
  )
}
function cook(data: Scaled, resume?: Session) {
  // A dish that is already on the stove was asked about when it began.
  withExpert(resume ? undefined : shelves[data.recipe.id]?.danger, () => startGuide(kitchen, data, resume))
}
/** Counts what the kitchen has had to say. */
let news = 0
function show(page: Page, subject: string | null) {
  settle()
  const heard = news
  const old = app.querySelector('.page-scroll')
  if (old) places.set(shownAt, old.scrollTop)
  shownAt = here()
  morph(subject, () => {
    active?.dispose()
    active = null
    screen?.dispose?.()
    screen = page
    app.replaceChildren(page.root, spoken)
    chrome(page.root)
    // The browser shows a page a little after it was made. What was said in between, it has missed.
    if (heard !== news) page.refresh?.()
    page.attached?.()
    document.title = page.title
    if (page.rests) page.rests()
    else returnTo(page, places.get(shownAt) ?? 0)
  })
}
/** Back to where a page was left. Home fills in its tables a moment later, and is too short until then. */
function returnTo(page: Page, top: number) {
  const scroll = page.root.querySelector('.page-scroll')
  if (!scroll) return
  scroll.scrollTo(0, top)
  const reached = scroll.scrollTop
  if (reached >= top - 1) return
  void comingSoon().then(() => {
    if (scroll.scrollTop === reached) scroll.scrollTo(0, top)
  })
}
/** What only one page needs, and is fetched when that page is asked for. */
type Late = {
  split: Awaited<ReturnType<typeof splitter>>
  shop: typeof import('./week/shop.ts').shoppingPage | null
  account: typeof import('./account/page.ts').accountPage | null
  settings: typeof import('./settings/index.ts') | null
  chat: typeof import('./plan/page.ts').planPage | null
  plans: typeof import('./plans/open.ts').plansAt | null
  unsure: typeof import('./plans/unsure.ts').unsurePage | null
}
/** Kept on the phone from the start (tools/build.ts), so the list also opens in a shop without a signal. */
const shopping = (): Promise<Late['shop']> =>
  import('./week/shop.ts').then(
    ({ shoppingPage }) => shoppingPage,
    () => null,
  )
/** The chat with everything it can show. Kept on the phone from the start. */
const chats = (): Promise<Late['chat']> =>
  import('./plan/page.ts').then(
    ({ planPage }) => planPage,
    () => null,
  )
/** Only few open it, and it is kept on the phone as well, so it can say that there is no connection. */
const accounts = (): Promise<Late['account']> =>
  import('./account/page.ts').then(
    ({ accountPage }) => accountPage,
    () => null,
  )
/** Kept on the phone from the start as well: erasing works without a connection. */
const settingPages = (): Promise<Late['settings']> => import('./settings/index.ts').catch(() => null)
/** Kept on the phone too: with the free days over, the app has to say so without a connection. */
const planPages = (): Promise<Late['plans']> =>
  import('./plans/open.ts').then(
    ({ plansAt }) => plansAt,
    () => null,
  )
const unsure = (): Promise<Late['unsure']> =>
  import('./plans/unsure.ts').then(
    ({ unsurePage }) => unsurePage,
    () => null,
  )
/** Goes to an address, also when it is the one already there. */
function go(address: string) {
  if (here() === address) void route()
  else location.hash = address
}
/** An erasing the server could never be told of is said once, whether or not the app opens. */
const tellLost = () => {
  if (stored(LOST)) void import('./settings/erase.ts').then((one) => one.tellLost()).catch(() => {})
}
/** What a row of the settings can do. */
const setting = () => ({
  ask: (what: Asked) => askOne(asking, what),
  origin,
  again: () => void route(),
  account: null,
})
/** Home, Explore and Chefs need no recipe data beyond the collection. */
function pageFor(
  kind: string | undefined,
  id: string | undefined,
  part: string | undefined,
  soon: readonly Soon[],
  { split, shop, account, settings, chat, plans, unsure }: Late,
): Page | null {
  switch (kind) {
    case undefined:
    case '':
      return kitchen.cards.length ? homePage(kitchen, { open, origin, bar, last: current }) : null
    case 'explore':
      return explorePage(kitchen, { open, origin, bar, amount: quantityLabel, excluded }, soon)
    case 'dish': {
      const dish = soon.find((one) => one.id === id)
      return dish ? soonPage(dish, origin, through, (people) => kitchen.draft(dish.id, people)) : null
    }
    case 'menu':
      return bookPage(bookAt(id), part, soon, split, {
        origin,
        moved(address) {
          // Turning to another region replaces the address, so Back still leaves in one step.
          history.replaceState(history.state, '', address)
          shownAt = address
          through = wayBack(...parts(address))
        },
        again: () => void route(),
      })
    case 'plan':
      return chat?.(kitchen, { open, origin }, id === 'week') ?? null
    case 'planner':
      return id === 'shopping' ? (shop?.(kitchen) ?? null) : weekPage(kitchen, { open, bar })
    case 'chefs': {
      const chef = chefById(id)
      if (!chef) return chefsPage(origin, bar)
      return chefPage(chef, { cards: gather(kitchen.cards, chosenMeat()), soon, open, origin })
    }
    case 'profile':
      return profilePage(kitchen, {
        open,
        origin,
        ask: (what) => askOne(asking, what),
        cook: (session) => cook(session.snapshot, session),
        back: stepBack(left?.address ?? '#/', t('Back', 'Bumalik', 'Indietro')),
      })
    case 'premium':
      stepped = false
      if (!plans) return null
      {
        const plan = plans(kitchen, soon, { go, before: shownAt })
        stepped = plan.behind
        return plan.page
      }
    case 'unsure':
      return (
        unsure?.(
          () =>
            void kitchen.reconnect().then(
              () => route(),
              () => {},
            ),
        ) ?? null
      )
    case 'account':
    case 'settings': {
      const at = settings?.settingsAt(kind === 'account' ? ACCOUNT : here(), shownAt, kitchen, {
        ...setting(),
        account: account && ((back, leave) => account(kitchen, back, leave)),
      })
      stepped = at?.behind ?? false
      // Opened anew, the page starts at its top. Come back to, it is where it was left.
      if (stepped) places.delete(here())
      return at?.page ?? null
    }
    case 'legal':
    case 'help': {
      const reading = readingAt(kind, id)
      if (!reading) return null
      const page = readingPage(reading, (address) => {
        // Another tab of the same page: the address is replaced, so Back still leaves in one step.
        history.replaceState(history.state, '', address)
        shownAt = address
        desk?.mark(address)
      })
      const desk = settings && panes() === 2 ? settings.readingDesk(page, here(), shownAt, setting()) : null
      return desk ?? page
    }
    default:
      return null
  }
}
/** Remembers the page that "Me" is opened from. */
function leave() {
  // A dish opened from "Me" is no way out of it: the page before stays the one to go back to.
  if (!shownAt || through?.href === ME) return
  left = { address: shownAt, through, meat: chosenMeat(), ...active?.place }
}
function open(card: RecipeCard, portions?: string) {
  if (!portions) {
    location.hash = recipeUrl(card)
    return
  }
  // Preserve quantity only in this navigation. Private meal details do not
  // belong in a shareable URL or a browser history entry.
  history.pushState(null, '', recipeUrl(card))
  void route(portions)
}
/** The recipe at an address. One that is being cooked opens, however someone has chosen to eat since. */
function dishAt(id: string | undefined, version: string | undefined) {
  const is = (c: RecipeCard) => c.id === id && (!version || c.version === version)
  const cooking = (c: RecipeCard) => kitchen.active.some(({ snapshot }) => snapshot.recipe.id === c.id)
  return kitchen.cards.find(is) ?? kitchen.every.find((c) => is(c) && cooking(c))
}
/** Whether a dish is on the menu, and only kept from this person by how they eat. */
async function hides(kind: string, id: string | undefined) {
  if (kitchen.every.some((c) => c.id === id)) return !kitchen.cards.some((c) => c.id === id)
  return kind === 'dish' && eats() !== 'any' && (await everyDish()).some((dish) => dish.id === id)
}
/** An address such as `#/menu/europe/italy`, in its parts. */
function parts(address: string): [kind?: string, id?: string, part?: string] {
  const [path = ''] = address.split('?')
  const [, kind, id, part] = path.split('/')
  return [kind, id, part]
}
/** A recipe come back to is cooked with the meat that was chosen in the settings meanwhile. */
function withMeat(card: RecipeCard | undefined, back: Left | null) {
  const meat = chosenMeat()
  if (!card || !back || meat === back.meat) return card
  return versionsOf(kitchen.cards, card.id).find((one) => one.meat === meat)?.card ?? card
}
const isReading = (kind?: string) => kind === 'legal' || kind === 'help'
/** Pages that show dishes of the menu, and so wait for its list. */
const waits = (kind?: string, id?: string) =>
  kind === 'explore' || kind === 'dish' || kind === 'premium' || kind === 'menu' || (kind === 'chefs' && !!id)
async function route(portions?: string, arrival = 0) {
  const token = ++revision
  const first = !opened
  opened = true
  const [asked, id, version] = parts(location.hash)
  const stove = asked === 'recipe' && kitchen.active.some(({ snapshot }) => snapshot.recipe.id === id)
  // The address stays as it is, so with a plan the page that was asked for is there.
  const kind = { on: asked, plan: 'premium', retry: 'unsure' }[gate(asked, stove)]
  if (kind === 'premium' && !theDoor().accounts) {
    history.replaceState(null, '', '#/')
    return route()
  }
  if (partGone(kind)) {
    // A part the owner switched off has no page: an address kept from before leads Home.
    history.replaceState(null, '', '#/')
    return route()
  }
  if (kind === 'account' && !theDoor().accounts) {
    // Nobody signs in here: an address kept from elsewhere leads to "Me".
    history.replaceState(null, '', ME)
    return route()
  }
  const [soon, split, shop, account, settings, chat, plans, unsureOne] = await Promise.all([
    waits(kind, id) ? comingSoon() : [],
    kind === 'menu' ? splitter(id) : null,
    kind === 'planner' && id === 'shopping' ? shopping() : null,
    kind === 'account' ? accounts() : null,
    kind === 'settings' || kind === 'account' || (panes() === 2 && isReading(kind)) ? settingPages() : null,
    kind === 'plan' ? chats() : null,
    kind === 'premium' ? planPages() : null,
    kind === 'unsure' ? unsure() : null,
  ])
  if (token !== revision) return
  const reading = readingAt(kind, id) !== null
  const aside = reading || isBeside(kind)
  if (aside && !beside) leave()
  const page = pageFor(kind, id, version, soon, {
    split,
    shop,
    account,
    settings,
    chat,
    plans,
    unsure: unsureOne,
  })
  if (page) {
    const before = shownAt
    const chef = kind === 'chefs' ? (id ?? lastChef) : null
    const dish = kind === 'dish' ? (id ?? null) : null
    const seen = active ? (current?.id ?? null) : lastDish
    show(page, chef && !seen ? `chef-${chef}` : (dish ?? seen))
    // A page to read is left the way it was reached, whichever page that was.
    if (reading) noteBehind(before !== '')
    else if (aside)
      noteBehind(
        kind === 'settings' || kind === 'account' || kind === 'premium'
          ? stepped
          : before !== '' && before === left?.address,
      )
    beside = aside
    lastChef = chef
    lastDish = dish
    if (!dish) through = wayBack(kind, id, version)
    // The kitchen tells the page on the screen itself when the server said something new.
    // The first page needs no look of its own: the kitchen has only just asked.
    if (!first && (kind === 'explore' || kind === 'plan' || kind === 'planner')) void kitchen.refresh()
    return
  }
  const back = beside && left?.address === here() ? left : null
  const card = withMeat(dishAt(id, version), back)
  // A dish this person is not shown gives way to its version with another meat, or to the rest.
  if (!card && (kind === 'recipe' || kind === 'dish') && (await hides(kind, id))) {
    if (token !== revision) return
    const instead = standIn(kitchen.cards, id)
    history.replaceState(null, '', instead ? recipeUrl(instead) : EXPLORE)
    return route(portions, arrival)
  }
  // An address kept from when the dish was still to come opens its recipe now that there is one.
  if ((kind !== 'recipe' && kind !== 'dish') || !card) {
    failure()
    return
  }
  try {
    const data = await kitchen.detail(card, portions ?? back?.portions)
    if (token !== revision) return
    beside = false
    if (back) through = back.through
    const next = new Detail(kitchen, data, card, surroundings(card, arrival), {
      cook,
      browse,
      back: through && { name: through.name, go: visit(through) },
      step,
      swap,
    })
    const place = () => {
      active?.dispose()
      active = next
      screen?.dispose?.()
      screen = null
      app.replaceChildren(next.root, spoken)
      if (back?.top) next.returnTo(back.top)
    }
    settle()
    const old = app.querySelector('.page-scroll')
    if (old) places.set(shownAt, old.scrollTop)
    current = card
    if (screen) morph(card.id, place)
    else place()
    document.title = `${local(card.title)} · Kucino`
    if (location.hash !== recipeUrl(card)) history.replaceState(null, '', recipeUrl(card))
    shownAt = location.hash
  } catch {
    if (token === revision) failure()
  }
}
function browse() {
  location.hash = EXPLORE
}
const visit = (way: Way) => () => {
  location.hash = way.href
}
/** Which page a dish opened from this one goes back to. Nothing means the collection. */
function wayBack(kind?: string, id?: string, part?: string): Way | null {
  if (kind === 'menu') return { name: bookName(bookAt(id)), href: bookPath(bookAt(id), part) }
  if (kind === 'planner' && !id) return { name: plannerName(), href: '#/planner' }
  if (kind === 'profile') return { name: meName(), href: ME }
  const chef = kind === 'chefs' ? chefById(id) : undefined
  return chef ? { name: chef.name, href: chefPath(chef.id) } : null
}
/** The foot of a tab page that is not the planner: its field and its plus lead there. */
const bar = (tab: Tab) => dock(tab).root
function disconnected() {
  kitchen.disconnected = true
  active?.refresh()
  screen?.refresh?.()
}
/** Answers change which dishes there are. "Me" and the settings follow in place, any other page is made again. */
const asking: Ask = {
  kitchen,
  origin,
  done: () => {
    if (beside) screen?.refresh?.()
    else if (kitchen.every.length) void route()
  },
}
/**
 * The first questions, once. Without a connection they wait for the dishes: their pictures
 * would be empty tiles, and after them the app could still not open.
 */
let questioned = false
function question() {
  if (questioned) return
  questioned = true
  askFirst(asking)
}
/**
 * Another tab of this browser changed what is kept, or this one is looked at again. The look
 * follows, and "Me" and the settings read their rows again, so no row shows what is no longer so.
 */
function elsewhere() {
  applyPalette()
  applyAccent()
  const kept = stored('kucino-ui-lang')
  if (kept && kept !== tongue)
    void speak(kept, 'follow').then((done) => {
      if (done && screen) void route()
    })
  else if (beside) screen?.refresh?.()
}
/** The dishes are here: the iCloud copy is followed from now on, and the page asked for is shown. */
async function begin() {
  unopened = false
  question()
  followCloud(kitchen, () => void route())
  await route()
  if (theDoor().person) void import('./week/sync.ts').then(({ followWeek }) => followWeek(kitchen))
  void comingSoon()
}
// What the owner set, as this device last heard it: before the first page is drawn.
recallPlans()
markParts()
onPlans(() => {
  markParts()
  // A tab, a row or a button that came or went is drawn with the next page; this one is drawn again.
  screen?.refresh?.()
})
applyPalette()
applyAccent()
followPhone()
feel()
if (history.state?.sheet) history.replaceState(null, '', location.href)
window.addEventListener('hashchange', () => void route())
// The settings have one pane or two. A page that only moves its parts does that by itself.
onRoom(() => {
  const [kind] = parts(here())
  if (screen && (kind === 'settings' || isReading(kind))) void route()
})
window.addEventListener('storage', ({ key }) => {
  if (key === null || key.startsWith('kucino-')) elsewhere()
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) elsewhere()
})
window.addEventListener('offline', disconnected)
window.addEventListener('online', () => void kitchen.reconnect().catch(disconnected))
kitchen.listen(() => {
  news++
  // The connection came back behind "This did not open": nobody should have to press for it.
  if (unopened && kitchen.every.length > 0 && !kitchen.denied) {
    void begin().catch(failure)
    return
  }
  if (kitchen.denied || (current && !kitchen.has(current))) {
    ++revision
    current = null
    if (modalOpen()) dismissSheet()
    failure()
    return
  }
  screen?.refresh?.()
})
if ('serviceWorker' in navigator)
  void navigator.serviceWorker.register('/worker.js', { updateViaCache: 'none' }).catch(() => {})
// A page of the menu opened by its address would ask for the list only after the collection has
// come. Asked for now, both are on their way together.
{
  const [kind, id] = parts(location.hash)
  if (waits(kind, id)) void everyDish()
}
// The words of the chosen language come first, so the first screen is not drawn in English
// and then again. For the three written languages nothing is fetched.
void speak(tongue, 'start')
  .then(() => {
    // A first visit is welcomed at once. The dishes go on loading behind the welcome, and under
    // it wait the first questions, so no dish is seen before they are answered.
    if (navigator.onLine) question()
    if (partOn('intro')) welcome()
    return kitchen.init().finally(tellLost)
  })
  .then(begin)
  .catch(failure)
// Not behind the welcome: a film that plays is no page that is scrolled.
void curtainUp().then(judgePace)
