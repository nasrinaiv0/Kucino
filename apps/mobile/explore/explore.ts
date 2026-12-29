import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { tally } from '../hearts/tally.ts'
import { Search } from '../icons.ts'
import { chosenMeat } from '../meats/choice.ts'
import { gather } from '../meats/family.ts'
import { type Book, inBook } from '../menu/books.ts'
import type { Soon } from '../menu/dishes.ts'
import { soonValues } from '../menu/find.ts'
import { soonShelf } from '../menu/shelf.ts'
import { bookCard, bookLink, bookName } from '../menu/table.ts'
import { readWish } from '../plan/wish.ts'
import { head } from '../shell/chrome.ts'
import { meLink } from '../shell/me.ts'
import { recipeNotice } from '../shell/notice.ts'
import type { Page } from '../shell/page.ts'
import type { Tab } from '../shell/tabs.ts'
import { button, el, icon, language, local, pressed, t, writing } from '../ui.ts'
import { categories } from './categories.ts'
import { address, type Choice, type Facet, matches, missingKinds, readChoice, valuesOf } from './facets.ts'
import { dishFilter } from './filter.ts'
import { flowing } from './flow.ts'
import { type Entry, nothing, type Shelf, tile } from './results.ts'

type Actions = {
  open: (card: RecipeCard, portions?: string) => void
  origin: (country: string) => string
  bar: (tab: Tab) => HTMLElement
  amount: (servings: number | null, portions: string) => string
  excluded: Set<string>
}
/** Full rows for two, three, four or six in a row. The rest are on the menu's own page. */
const TABLE_SHOWN = 12
const NOBODY: ReadonlySet<string> = new Set()

export function explorePage(kitchen: Kitchen, actions: Actions, soon: readonly Soon[] = []): Page {
  const { excluded, open, origin, amount } = actions
  let shelf: Shelf = 'all'
  const choice = readChoice(location.hash)
  const query = el('input', '')
  query.type = 'search'
  query.placeholder = t('Search recipes', 'Maghanap ng recipe', 'Cerca ricette')
  query.setAttribute('aria-label', query.placeholder)
  const results = el('div', 'collection')
  const offline = el(
    'p',
    'quiet',
    t(
      'Offline. You can open recipes you saw before.',
      'Offline. Mabubuksan ang mga resiping nakita mo na.',
      'Offline. Puoi aprire le ricette già viste.',
    ),
  )
  const cooking = (card: RecipeCard) =>
    kitchen.active.some(
      ({ snapshot: { recipe } }) => recipe.id === card.id && recipe.version === card.version,
    )
  const typed = () => query.value.trim().toLocaleLowerCase(language)
  /** What this shelf shows for a choice of filters, a search and ingredients to hide. */
  const list = (wanted: Choice | null, words = typed(), avoid: ReadonlySet<string> = excluded): Entry[] => {
    const cards = kitchen.cards.filter(
      (card) =>
        !card.ingredients.some((i) => avoid.has(i.ingredientId)) &&
        (!wanted || matches(valuesOf(card), wanted)) &&
        [local(card.title), card.author, card.cuisine, origin(card.country)]
          .join(' ')
          .toLocaleLowerCase(language)
          .includes(words),
    )
    if (shelf === 'history')
      return kitchen.history.flatMap((meal) => {
        const card = cards.find((c) => c.id === meal.recipeId && c.version === meal.version)
        if (!card) return []
        const time = new Date(meal.completedAt).toLocaleString(writing, {
          dateStyle: 'medium',
          timeStyle: 'medium',
        })
        const note = [time, amount(card.servings, meal.actualPortions), meal.version].join(' · ')
        return [{ card, note, portions: meal.actualPortions }]
      })
    // Saved recipes stay exactly as saved. Browsing shows each dish once.
    return (shelf === 'all' ? gather(cards, chosenMeat()) : cards)
      .filter((c) => shelf === 'all' || kitchen.bookmarked(c.id, c.version))
      .map((card) => ({
        card,
        note: cooking(card)
          ? t('Still cooking', 'Niluluto pa', 'In preparazione')
          : el('span', 'with-people', origin(card.country), tally(kitchen.popular, card.id, 'loved')),
      }))
  }
  /**
   * Dishes of the menu that fit. They are not kept among the saved or the cooked ones, and the
   * cards do not know every ingredient, so none is shown to someone who hides one.
   */
  const later = (wanted: Choice) =>
    shelf === 'all' && !excluded.size
      ? soon.filter(
          (dish) =>
            matches(soonValues(dish), wanted) &&
            [dish.name, ...dish.country.map(origin)].join(' ').toLocaleLowerCase(language).includes(typed()),
        )
      : []
  const reset = () => {
    query.value = ''
    filter.clear()
  }
  const show = () => {
    const found = list(choice)
    const coming = later(choice)
    offline.hidden = !kitchen.disconnected
    for (const option of shelves.children)
      if (option instanceof HTMLElement) pressed(option, option.dataset.shelf === shelf)
    const empty = () =>
      nothing({
        shelf,
        words: typed(),
        // Narrowed only if this shelf holds something once the search and filters are gone.
        narrowed: list(null, '', NOBODY).length > 0,
        missing: missingKinds([...kitchen.cards.map((card) => valuesOf(card)), ...soon.map(soonValues)]),
        reset,
      })
    const none = !found.length && !coming.length
    const food = readWish()
    results.replaceChildren(...(none ? [empty()] : found.map((entry) => tile(entry, open, food))))
    results.hidden = !found.length && !none
    const looking = typed() !== '' || Object.values(choice).some((chosen) => chosen.size > 0)
    // A dish on two menus is shown once. The large one is a card until someone looks for something.
    const table = inBook(coming, 'vegetarian')
    const europe = inBook(coming, 'europe').filter((dish) => !table.includes(dish))
    book.hidden = looking || !europe.length
    served.show(table, looking)
    inEurope.show(looking ? europe : [], looking)
    const rest = coming.filter((dish) => !table.includes(dish) && !europe.includes(dish))
    others.show(
      rest.filter(({ recipe }) => recipe),
      looking,
    )
    waiting.show(
      rest.filter(({ recipe }) => !recipe),
      looking,
    )
    filter.update(found.length + coming.length)
    kinds.update()
    note.hidden = shelf !== 'all' || !choice.type.has('special')
  }
  const settled = () => {
    // Rewriting the address keeps the view shareable without adding Back steps.
    history.replaceState(history.state, '', address('#/explore', choice))
    kinds.reveal()
  }
  /** On neither of the two menus, and ready to cook. */
  const others = soonShelf(origin, { title: t('Dishes', 'Mga putahe', 'Piatti') })
  /** Only dishes whose recipe is still to come may promise one. */
  const waiting = soonShelf(origin)
  const onMenu = (menu: Book) =>
    soonShelf(origin, { title: bookName(menu), link: bookLink(menu), first: TABLE_SHOWN })
  const served = onMenu('vegetarian')
  const inEurope = onMenu('europe')
  // The second only where both fit beside each other (styles/wide.css).
  const book = el('section', 'on-table', bookCard('europe', soon), bookCard('vegetarian', soon))
  const filter = dishFilter({
    cards: kitchen.cards,
    choice,
    excluded,
    soon: soon.map(soonValues),
    origin,
    count: (facet: Facet, value: string) => {
      const wanted = { ...choice, [facet]: new Set([value]) }
      return list(wanted).length + later(wanted).length
    },
    changed: () => show(),
    settled,
  })
  const kinds = categories(kitchen.cards, choice, soon)
  const note = el(
    'div',
    'fine',
    el(
      'p',
      '',
      t(
        'Kucino’s picks, not a chef’s.',
        'Pili ng Kucino, hindi ng isang chef.',
        'Scelti da Kucino, non da uno chef.',
      ),
    ),
    recipeNotice(),
  )
  const names: readonly (readonly [Shelf, string])[] = [
    ['all', t('Recipes', 'Mga resipe', 'Ricette')],
    ['saved', t('Saved', 'Naka-save', 'Salvate')],
    ['history', t('History', 'Kasaysayan', 'Cronologia')],
  ]
  const shelves = el('div', 'segments')
  for (const [name, label] of names) {
    const option = button(
      '',
      label,
      () => {
        shelf = name
        show()
      },
      label,
    )
    option.dataset.shelf = name
    shelves.append(option)
  }
  query.addEventListener('input', show)
  const title = t('Explore', 'Tuklasin', 'Esplora')
  const field = el('label', 'material', icon(Search, 18), query)
  const row = el('div', 'search', field)
  const scroll = el(
    'div',
    'page-scroll',
    el('header', 'page-head', el('h1', '', title)),
    row,
    shelves,
    kinds.root,
    filter.summary,
    note,
    offline,
    results,
    book,
    inEurope.root,
    served.root,
    others.root,
    waiting.root,
  )
  const me = meLink()
  // First in the page, so a keyboard reaches the filters before all the dishes.
  const root = el(
    'main',
    `page explore${filter.root.hidden ? ' unfiltered' : ''}`,
    head(title, ...flowing({ scroll, row, field, filter: filter.root, me }), filter.root, me),
    scroll,
    actions.bar('explore'),
  )
  show()
  return { root, title: `${title} · Kucino`, refresh: show, attached: kinds.reveal }
}
