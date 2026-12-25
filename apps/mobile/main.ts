import type { Scaled, Session } from '../../packages/contracts/cooking.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'
import { chefById } from './chefs/chefs.ts'
import { chefPage, chefsPage } from './chefs/pages.ts'
import { Kitchen } from './data.ts'
import { Detail, origin, quantityLabel } from './detail.ts'
import { explorePage } from './explore/explore.ts'
import { startGuide } from './guide.ts'
import { homePage } from './home/home.ts'
import {
  Bone,
  BookOpen,
  ChevronRight,
  Contrast,
  History,
  Languages,
  Palette,
  Refresh,
  Trash,
  Wind,
} from './icons.ts'
import { chosenMeat, forgetMeat, rememberMeat } from './meats/choice.ts'
import { familyOf, gather, type Meat, versionsOf } from './meats/family.ts'
import { meatPicker } from './meats/swap.ts'
import { planPage } from './plan/page.ts'
import { forgetWish } from './plan/wish.ts'
import { accentPicker, applyAccent } from './shell/accent.ts'
import { chrome } from './shell/chrome.ts'
import { followCloud, forgetCloud } from './shell/cloud.ts'
import { dock } from './shell/dock.ts'
import { feel } from './shell/haptics.ts'
import { languageSheet } from './shell/language.ts'
import { morph } from './shell/morph.ts'
import type { Page } from './shell/page.ts'
import { followPhone } from './shell/phone.ts'
import type { Tab } from './shell/tabs.ts'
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
  type Sheet,
  setSteam,
  sheet,
  speak,
  steamWanted,
  t,
  tongue,
} from './ui.ts'

const app = document.querySelector('#app') as HTMLElement
const kitchen = new Kitchen()
let active: Detail | null = null
let revision = 0
let current: RecipeCard | null = null
let screen: Page | null = null
let lastChef: string | null = null
let shownAt = ''
// Coming back to a page returns to where it was left.
const places = new Map<string, number>()
const EXPLORE = '#/explore'
const excluded = new Set<string>()
const recipes = () => t('Recipes', 'Mga resipe', 'Ricette')
const options = () => t('Recipe options', 'Mga opsiyon', 'Opzioni ricetta')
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
function afterClose(panel: Sheet, fn: () => void) {
  if (history.state?.sheet) {
    window.addEventListener('popstate', fn, { once: true })
    panel.close()
  } else {
    panel.close()
    fn()
  }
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
        t(
          'This recipe isn’t available. Check your connection or choose another recipe.',
          'Hindi makuha ang resipe. Suriin ang koneksiyon o pumili ng iba.',
          'Ricetta non disponibile. Controlla la connessione o scegline un’altra.',
        ),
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
function pageFor(kind: string | undefined, id: string | undefined): Page | null {
  switch (kind) {
    case undefined:
    case '':
      return kitchen.cards.length ? homePage(kitchen, { open, settings, origin, bar, last: current }) : null
    case 'explore':
      return explorePage(kitchen, { open, origin, bar, amount: quantityLabel, excluded })
    case 'plan':
      return planPage(kitchen, { open, settings, origin })
    case 'chefs': {
      const chef = chefById(id)
      return chef ? chefPage(chef, origin) : chefsPage(origin, bar)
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
async function route(portions?: string, arrival = 0) {
  const token = ++revision
  const [path = ''] = location.hash.split('?')
  const [, kind, id, version] = path.split('/')
  const page = pageFor(kind, id)
  if (page) {
    const chef = kind === 'chefs' ? (id ?? lastChef) : null
    lastChef = chef
    show(page, chef ? `chef-${chef}` : (active && current?.id) || null)
    if (kind === 'explore' || kind === 'plan')
      void kitchen.refresh().then(() => screen === page && page.refresh?.())
    return
  }
  const card = kitchen.cards.find((c) => c.id === id && (!version || c.version === version))
  if (kind !== 'recipe' || !card) {
    failure()
    return
  }
  try {
    const data = await kitchen.detail(card, portions)
    if (token !== revision) return
    const next = new Detail(kitchen, data, card, surroundings(card, arrival), {
      cook,
      browse,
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
  for (const style of ['system', 'light', 'dark'] as const) {
    const label = {
      system: t('System', 'Sistema', 'Sistema'),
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
  const clear = action(
    t('Forget this profile', 'Alisin ang profile', 'Dimentica questo profilo'),
    Trash,
    () => {
      const warn = el(
        'p',
        '',
        t(
          'You will lose local access to saved recipes and any unsynced cooking progress.',
          'Mawawala ang access sa mga resipe at hindi pa na-sync na gawain.',
          'Perderai l’accesso locale alle ricette e ai progressi non sincronizzati.',
        ),
      )
      const confirm = action(t('Confirm reset', 'Kumpirmahin', 'Conferma'), Trash, async () => {
        confirm.disabled = true
        try {
          await kitchen.leave()
          forgetWish()
          forgetMeat()
          await forgetCloud()
          location.reload()
        } catch {
          confirm.disabled = false
          announce(t('Please reconnect and retry.', 'Kumonekta at subukan muli.', 'Riconnettiti e riprova.'))
        }
      })
      clear.replaceWith(warn, confirm)
    },
    'secondary',
  )
  body.append(
    el('h3', '', icon(Languages), t('Language', 'Wika', 'Lingua')),
    picker,
    el(
      'h3',
      '',
      icon(Bone),
      t('Meat in pork dishes', 'Karne sa putaheng baboy', 'Carne nei piatti di maiale'),
    ),
    meatPicker((meat) => afterClose(dialog, () => swap(meat))),
    el('h3', '', icon(Contrast), t('Appearance', 'Hitsura', 'Aspetto')),
    themes,
    el('h3', '', icon(Palette), t('Accent colour', 'Kulay ng diin', 'Colore d’accento')),
    accentPicker(),
    el('h3', '', icon(Wind), t('Steam and mist', 'Usok at singaw', 'Vapore e nebbia')),
    steam,
    el('h3', '', icon(History), t('Cooking and privacy', 'Pagluluto at privacy', 'Cucina e privacy')),
    el(
      'p',
      'quiet',
      t(
        'Temporary demo profile. No location. Only meals you confirm are saved.',
        'Pansamantalang profile. Walang lokasyon. Kumpirmadong luto lang ang itatala.',
        'Profilo demo temporaneo. Nessuna posizione. Salviamo solo i piatti confermati.',
      ),
    ),
    el(
      'p',
      'quiet',
      kitchen.recovery?.persistent
        ? t(
            'Encrypted offline recovery for up to 24 hours.',
            'Naka-encrypt na pag-recover hanggang 24 na oras.',
            'Ripristino offline cifrato fino a 24 ore.',
          )
        : t(
            'Offline recovery unavailable.',
            'Walang offline recovery.',
            'Ripristino offline non disponibile.',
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
applyTheme()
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
  .then(() => kitchen.init())
  .then(() => {
    followCloud(kitchen, () => void route())
    return route()
  })
  .catch(failure)
