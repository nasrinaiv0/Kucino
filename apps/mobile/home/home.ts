import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { chefs } from '../chefs/chefs.ts'
import { chefTile } from '../chefs/tile.ts'
import type { Kitchen } from '../data.ts'
import { answers } from '../diet/choice.ts'
import { warned } from '../diet/sign.ts'
import { categories } from '../explore/categories.ts'
import { cautionOf } from '../facts/caution.ts'
import { proposable } from '../facts/danger.ts'
import { heart } from '../hearts/heart.ts'
import { topDishes } from '../hearts/top.ts'
import { ArrowRight, CookingPot } from '../icons.ts'
import { chosenMeat } from '../meats/choice.ts'
import { familyOf, gather } from '../meats/family.ts'
import { BOOKS } from '../menu/books.ts'
import { comingSoon } from '../menu/load.ts'
import { bookCard, bookGhost } from '../menu/table.ts'
import { readWish } from '../plan/wish.ts'
import { noticeLine } from '../plans/state.ts'
import { head } from '../shell/chrome.ts'
import { logo } from '../shell/logo.ts'
import { glass } from '../shell/material.ts'
import { meLink } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { dishRow } from '../shell/row.ts'
import type { Tab } from '../shell/tabs.ts'
import { action, el, icon, language, local, t } from '../ui.ts'
import { deck } from './deck.ts'

const CHEFS_SHOWN = 8
const LOGO = 34
type Actions = {
  open: (card: RecipeCard) => void
  origin: (country: string) => string
  bar: (tab: Tab) => HTMLElement
  /** The dish last looked at, so coming back finds it in front. */
  last: RecipeCard | null
}
/** The dish that Home opens on. */
const GREETING = 'halo'
export function homePage(kitchen: Kitchen, actions: Actions): Page {
  const { cards: all } = kitchen
  const cards = gather(all, chosenMeat()).filter(({ id }) => proposable(id))
  const last = cards.findIndex((c) => actions.last && familyOf(c.id) === familyOf(actions.last.id))
  const food = readWish()
  const loved = answers()?.countries ?? []
  // The greeting is something this person loves and can eat. Where it is another dish, one on
  // either side of it shows at once that the counter turns.
  const welcome = (c: RecipeCard) => !cautionOf(c, food) && (!loved.length || loved.includes(c.country))
  const greeting = cards.findIndex((c) => c.id === GREETING && welcome(c))
  const beside = cards.findIndex((c, at) => at > 0 && welcome(c))
  const start = last >= 0 ? last : greeting >= 0 ? greeting : Math.max(0, beside)
  const name = el('h1', '')
  const place = el('p', 'place')
  const facing = el('div', 'facing', name, place)
  facing.setAttribute('aria-live', 'polite')
  let shown = cards[start]
  const face = (index: number) => {
    shown = cards[index]
    if (!shown) return
    name.textContent = local(shown.title)
    place.textContent = actions.origin(shown.country)
    facing.classList.remove('fresh')
    void facing.offsetWidth // Restarts the short fade for the new name.
    facing.classList.add('fresh')
    love.refresh()
  }
  const love = heart(kitchen, () => shown)
  const top = topDishes(kitchen, cards, actions.open)
  const dishes = deck(cards, start, t('Dishes', 'Mga putahe', 'Piatti'), face, actions.open, (card) =>
    warned(card, actions.origin(card.country), food),
  )
  face(start)
  const mine = el('section', 'mine')
  const notice = el('p', 'owner-notice')
  notice.setAttribute('role', 'note')
  const row = (card: RecipeCard, note: string) => dishRow({ card, note, open: () => actions.open(card) })
  const refresh = () => {
    const busy = kitchen.active.flatMap((session) => {
      const { id, version } = session.snapshot.recipe
      // A dish on the stove is finished, however someone has chosen to eat since.
      return kitchen.every.filter((c) => c.id === id && c.version === version)
    })
    const kept = all.filter((c) => kitchen.bookmarked(c.id, c.version) && !busy.includes(c))
    mine.replaceChildren(
      ...[...new Set(busy)].map((c) => row(c, t('Still cooking', 'Niluluto pa', 'In preparazione'))),
      ...kept.map((c) => row(c, t('Saved', 'Naka-save', 'Salvata'))),
    )
    mine.hidden = !mine.childElementCount
    // One line from the owner, as plain text, until its last day. Nothing where there is none.
    notice.textContent = noticeLine(language)
    notice.hidden = !notice.textContent
    love.refresh()
    top.refresh()
  }
  refresh()
  // Under the fold, and filled once the app is open: the first screen never waits for it.
  // Its place is kept free from the start, so nothing below it moves when it comes.
  const table = el('section', 'on-table', ...BOOKS.map(bookGhost))
  void comingSoon().then((dishes) =>
    table.replaceChildren(...BOOKS.map((book) => bookCard(book, dishes)).filter((card) => card !== null)),
  )
  const more = el('a', 'more', t('See all', 'Lahat', 'Vedi tutti'), icon(ArrowRight, 17))
  more.href = '#/chefs'
  const root = el(
    'main',
    'page home',
    el(
      'div',
      'page-scroll',
      el('header', 'bar', el('span', 'wordmark', logo(LOGO), 'Kucino')),
      notice,
      el(
        'section',
        'counter',
        dishes.root,
        el(
          'div',
          'counter-text',
          facing,
          el(
            'div',
            'counter-actions',
            action(
              t('See recipe', 'Tingnan ang resipe', 'Vedi ricetta'),
              CookingPot,
              () => shown && actions.open(shown),
            ),
            love.root,
          ),
        ),
      ),
      mine,
      top.root,
      table,
      categories(cards).root,
      chefs.length > 0 &&
        el(
          'section',
          'chef-row',
          el(
            'div',
            'section-top',
            el('h2', '', t('Chefs of the world', 'Mga chef ng mundo', 'Chef dal mondo')),
            more,
          ),
          el(
            'ul',
            'chef-strip',
            ...chefs.slice(0, CHEFS_SHOWN).map((chef) => el('li', '', chefTile(chef, actions.origin))),
          ),
        ),
    ),
    head('Kucino', glass(meLink())),
    actions.bar('home'),
  )
  return { root, title: 'Kucino', attached: dishes.settle, refresh, dispose: dishes.dispose }
}
