import type { Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'
import { quantityLabel } from './amounts.ts'
import { chefById, chefPath } from './chefs/chefs.ts'
import { chefPage, chefsPage } from './chefs/pages.ts'
import { Kitchen } from './data.ts'
import { Detail, origin } from './detail.ts'
import { askAgain, askFirst } from './diet/ask.ts'
import { eats, forgetAnswers, offersMeat } from './diet/choice.ts'
import { dietName } from './diet/steps.ts'
import { explorePage } from './explore/explore.ts'
import { startGuide } from './guide.ts'
import { homePage } from './home/home.ts'
import {
  Bone,
  BookOpen,
  ChevronRight,
  CookingPot,
  Languages,
  Palette,
  Refresh,
  ShieldCheck,
  Trash,
  Wind,
} from './icons.ts'
import { welcome, welcomeRow } from './intro/index.ts'
import { chosenMeat, forgetMeat, rememberMeat } from './meats/choice.ts'
import { familyOf, gather, type Meat, standIn, versionsOf } from './meats/family.ts'
import { meatPicker } from './meats/swap.ts'
import { bookAt, bookPath } from './menu/books.ts'
import type { Soon } from './menu/dishes.ts'
import { comingSoon, everyDish } from './menu/load.ts'
import { soonPage } from './menu/page.ts'
import { bookName, bookPage } from './menu/table.ts'
import { planPage } from './plan/page.ts'
import { forgetWish } from './plan/wish.ts'
import { accentPicker, applyAccent } from './shell/accent.ts'
import { afterClose } from './shell/after.ts'
import type { Way } from './shell/back.ts'
import { chrome } from './shell/chrome.ts'
import { followCloud, forgetCloud } from './shell/cloud.ts'
import { dock } from './shell/dock.ts'
import { feel } from './shell/haptics.ts'
import { languageSheet } from './shell/language.ts'
import { morph, settle } from './shell/morph.ts'
import type { Page } from './shell/page.ts'
import { applyPalette, palettePicker } from './shell/palette.ts'
import { followPhone } from './shell/phone.ts'
import { segmented } from './shell/segments.ts'
import { plannerName, type Tab } from './shell/tabs.ts'
import { TONGUES } from './shell/tongues.ts'
import {
  action,
  announce,
  applyTheme,
  button,
  dismissSheet,
  el,
  fill,
  icon,
  local,
  modalOpen,
  pressed,
  setSteam,
  sheet,
  speak,
  steamWanted,
  t,
  tongue,
} from './ui.ts'
import { weekPage } from './week/page.ts'
import { shoppingPage } from './week/shop.ts'
import { forgetWeek } from './week/store.ts'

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
// Coming back to a page returns to where it was left.
const places = new Map<string, number>()
const EXPLORE = '#/explore'
const excluded = new Set<string>()
const recipes = () => t('Recipes', 'Mga resipe', 'Ricette')
const options = () => t('Settings', 'Mga setting', 'Impostazioni')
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
function failure() {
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
        t('This did not open. Try again.', 'Hindi ito nabuksan. Subukan muli.', 'Non si è aperta. Riprova.'),
      ),
      action(t('Try again', 'Subukan muli', 'Riprova'), Refresh, () => location.reload()),
      kitchen.cards.length > 0 && action(recipes(), BookOpen, browse, 'secondary'),
    ),
  )
}
function cook(data: Scaled, resume?: Session) {
  startGuide(kitchen, data, resume)
}
function show(page: Page, subject: string | null) {
  settle()
  const old = app.querySelector('.page-scroll')
  if (old) places.set(shownAt, old.scrollTop)
  shownAt = location.hash
  morph(subject, () => {
    active?.dispose()
    active = null
    screen?.dispose?.()
    screen = page
    app.replaceChildren(page.root, spoken)
    chrome(page.root)
    page.attached?.()
    document.title = page.title
    page.root.querySelector('.page-scroll')?.scrollTo(0, places.get(shownAt) ?? 0)
  })
}
/** Home, Explore and Chefs need no recipe data beyond the collection. */
function pageFor(
  kind: string | undefined,
  id: string | undefined,
  part: string | undefined,
  soon: readonly Soon[],
): Page | null {
  switch (kind) {
    case undefined:
    case '':
      return kitchen.cards.length ? homePage(kitchen, { open, settings, origin, bar, last: current }) : null
    case 'explore':
      return explorePage(kitchen, { open, origin, bar, amount: quantityLabel, excluded }, soon)
    case 'dish': {
      const dish = soon.find((one) => one.id === id)
      return dish ? soonPage(dish, origin, through, (people) => kitchen.draft(dish.id, people)) : null
    }
    case 'menu':
      return bookPage(bookAt(id), part, soon, {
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
      return planPage(kitchen, { open, settings, origin }, id === 'week')
    case 'planner':
      return id === 'shopping' ? shoppingPage(kitchen) : weekPage(kitchen, { open, settings, bar })
    case 'chefs': {
      const chef = chefById(id)
      if (!chef) return chefsPage(origin, bar)
      return chefPage(chef, { cards: gather(kitchen.cards, chosenMeat()), soon, open, origin })
    }
    default:
      return null
  }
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
async function route(portions?: string, arrival = 0) {
  const token = ++revision
  const [kind, id, version] = parts(location.hash)
  const waits = kind === 'explore' || kind === 'dish' || kind === 'menu' || (kind === 'chefs' && id)
  const soon = waits ? await comingSoon() : []
  if (token !== revision) return
  const page = pageFor(kind, id, version, soon)
  if (page) {
    const chef = kind === 'chefs' ? (id ?? lastChef) : null
    const dish = kind === 'dish' ? (id ?? null) : null
    const left = active ? (current?.id ?? null) : lastDish
    show(page, chef && !left ? `chef-${chef}` : (dish ?? left))
    lastChef = chef
    lastDish = dish
    if (!dish) through = wayBack(kind, id, version)
    if (kind === 'explore' || kind === 'plan' || kind === 'planner')
      void kitchen.refresh().then(() => screen === page && page.refresh?.())
    return
  }
  const card = dishAt(id, version)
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
    const data = await kitchen.detail(card, portions)
    if (token !== revision) return
    const next = new Detail(kitchen, data, card, surroundings(card, arrival), {
      cook,
      browse,
      back: through && { name: through.name, go: visit(through) },
      settings,
      step,
      swap,
    })
    const place = () => {
      active?.dispose()
      active = next
      screen?.dispose?.()
      screen = null
      app.replaceChildren(next.root, spoken)
    }
    settle()
    const old = app.querySelector('.page-scroll')
    if (old) places.set(shownAt, old.scrollTop)
    current = card
    if (screen) morph(card.id, place)
    else place()
    shownAt = location.hash
    document.title = `${local(card.title)} · Kucino`
    if (location.hash !== recipeUrl(card)) history.replaceState(null, '', recipeUrl(card))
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
  const chef = kind === 'chefs' ? chefById(id) : undefined
  return chef ? { name: chef.name, href: chefPath(chef.id) } : null
}
/** The foot of a tab page that is not the planner: its field and its plus lead there. */
const bar = (tab: Tab) => dock(tab).root
function settings() {
  const dialog = sheet(options())
  const body = dialog.body
  const now = TONGUES.find(({ tag }) => tag === tongue)
  const mine = el('span', 'own', now?.own ?? 'English')
  mine.lang = tongue
  // One row for all the languages: the list is long, so it opens as a sheet of its own.
  const picker = button(
    'choice',
    null,
    () =>
      afterClose(dialog, () => {
        const panel = languageSheet((tag) =>
          afterClose(panel, () => {
            void speak(tag).then(() => route())
          }),
        )
      }),
    mine,
    icon(ChevronRight, 18),
  )
  picker.setAttribute(
    'aria-label',
    fill(t('Language: {name}', 'Wika: {name}', 'Lingua: {name}'), { name: mine.textContent }),
  )
  const themes = el('div', 'segments')
  themes.setAttribute('role', 'group')
  themes.setAttribute('aria-label', t('Light or dark', 'Maliwanag o madilim', 'Chiaro o scuro'))
  const accents = accentPicker()
  for (const style of ['system', 'light', 'dark'] as const) {
    const label = {
      system: t('Auto', 'Awto', 'Auto'),
      light: t('Light', 'Maliwanag', 'Chiaro'),
      dark: t('Dark', 'Madilim', 'Scuro'),
    }[style]
    const b = button(
      '',
      label,
      () => {
        applyTheme(style)
        for (const option of themes.querySelectorAll('button')) pressed(option, option === b)
      },
      label,
    )
    pressed(b, document.documentElement.dataset.theme === style)
    themes.append(b)
  }
  segmented(themes)
  const steam = el('div', 'segments')
  for (const on of [true, false]) {
    const label = on ? t('On', 'Bukas', 'Attivo') : t('Off', 'Sarado', 'Disattivo')
    const b = button(
      '',
      label,
      () => {
        setSteam(on)
        for (const option of steam.querySelectorAll('button')) pressed(option, option === b)
      },
      label,
    )
    pressed(b, steamWanted() === on)
    steam.append(b)
  }
  segmented(steam)
  const clear = action(
    t('Erase my data', 'Burahin ang datos ko', 'Cancella i miei dati'),
    Trash,
    () => {
      const warn = el(
        'p',
        '',
        t(
          'You will lose your saved recipes, planner and history.',
          'Mawawala ang mga naka-save mong resipe, planner at kasaysayan.',
          'Perderai le ricette salvate, la settimana e la cronologia.',
        ),
      )
      const confirm = action(t('Yes, erase it', 'Oo, burahin', 'Sì, cancella'), Trash, async () => {
        confirm.disabled = true
        try {
          await kitchen.leave()
          forgetWish()
          forgetWeek()
          forgetMeat()
          forgetAnswers()
          await forgetCloud()
          location.reload()
        } catch {
          confirm.disabled = false
          announce(
            t(
              'No connection. Try again.',
              'Walang koneksyon. Subukan muli.',
              'Nessuna connessione. Riprova.',
            ),
          )
        }
      })
      clear.replaceWith(warn, confirm)
    },
    'secondary',
  )
  body.append(
    el('h3', '', icon(Languages), t('Language', 'Wika', 'Lingua')),
    picker,
    el('h3', '', icon(CookingPot), t('How you eat', 'Paano ka kumain', 'Come mangi')),
    button(
      'choice',
      fill(t('How you eat: {name}', 'Paano ka kumain: {name}', 'Come mangi: {name}'), {
        name: dietName(eats()),
      }),
      () => afterClose(dialog, () => askAgain(asking)),
      dietName(eats()),
      icon(ChevronRight, 18),
    ),
    // Someone who eats no meat has none to choose.
    ...(offersMeat('beef')
      ? [
          el(
            'h3',
            '',
            icon(Bone),
            t('Meat in pork dishes', 'Karne sa putaheng baboy', 'Carne nei piatti di maiale'),
          ),
          meatPicker((meat) => afterClose(dialog, () => swap(meat))),
        ]
      : []),
    // The three belong together, so one name and one look over all of them is enough.
    el('h3', '', icon(Palette), t('Theme', 'Tema', 'Tema')),
    palettePicker(accents.mark),
    themes,
    accents.row,
    el('h3', '', icon(Wind), t('Steam', 'Singaw', 'Vapore')),
    steam,
    welcomeRow((then) => afterClose(dialog, then)),
    el('h3', '', icon(ShieldCheck), t('Privacy', 'Privacy', 'Privacy')),
    el(
      'p',
      'quiet',
      t(
        'No account. No location. Your answers stay on this device until you erase them.',
        'Walang account. Walang lokasyon. Nasa device mo lang ang mga sagot mo hanggang burahin mo.',
        'Nessun account. Nessuna posizione. Le tue risposte restano su questo dispositivo finché non le cancelli.',
      ),
    ),
    el(
      'p',
      'quiet',
      t(
        'Hearts and cooked dishes are counted, without names.',
        'Binibilang ang mga puso at nalutong putahe, walang pangalan.',
        'Cuori e piatti cucinati si contano, senza nomi.',
      ),
    ),
    el(
      'p',
      'quiet',
      kitchen.recovery?.persistent
        ? t(
            'Works offline for up to 24 hours.',
            'Gumagana nang offline hanggang 24 na oras.',
            'Funziona offline fino a 24 ore.',
          )
        : t(
            'This device cannot keep things for offline use.',
            'Hindi makapag-imbak ang device para sa offline.',
            'Questo dispositivo non conserva nulla per l’uso offline.',
          ),
    ),
    clear,
  )
}
function disconnected() {
  kitchen.disconnected = true
  active?.refresh()
  screen?.refresh?.()
}
/** Answers change which dishes there are, so the page on the screen is made again. */
const asking = {
  kitchen,
  origin,
  done: () => {
    if (kitchen.every.length) void route()
  },
}
applyPalette()
applyAccent()
followPhone()
feel()
if (history.state?.sheet) history.replaceState(null, '', location.href)
window.addEventListener('hashchange', () => void route())
window.addEventListener('offline', disconnected)
window.addEventListener('online', () => void kitchen.reconnect().catch(disconnected))
kitchen.listen(() => {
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
// The words of the chosen language come first, so the first screen is not drawn in English
// and then again. For the three written languages nothing is fetched.
void speak(tongue, false)
  .then(() => {
    // A first visit is welcomed at once. The dishes go on loading behind the welcome, and under
    // it wait the first questions, so no dish is seen before they are answered.
    askFirst(asking)
    welcome()
    return kitchen.init()
  })
  .then(() => {
    followCloud(kitchen, () => void route())
    return route()
  })
  .then(() => void comingSoon())
  .catch(failure)
