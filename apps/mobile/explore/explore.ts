import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { dishPhoto } from '../home/deck.ts'
import { BookOpen, Search } from '../icons.ts'
import { chosenMeat } from '../meats/choice.ts'
import { gather } from '../meats/family.ts'
import { photoCard } from '../shell/card.ts'
import { glass } from '../shell/material.ts'
import { recipeNotice } from '../shell/notice.ts'
import type { Page } from '../shell/page.ts'
import type { Tab } from '../shell/tabs.ts'
import { button, el, icon, language, local, picture, pressed, t } from '../ui.ts'
import { categories } from './categories.ts'
import { address, matches, readChoice, valuesOf } from './facets.ts'
import { dishFilter } from './filter.ts'

type Actions = {
  open: (card: RecipeCard, portions?: string) => void
  origin: (country: string) => string
  bar: (tab: Tab) => HTMLElement
  amount: (servings: number | null, portions: string) => string
  excluded: Set<string>
}
type Entry = { card: RecipeCard; note: string; portions?: string }
type Shelf = 'all' | 'saved' | 'history'

function tile({ card, note, portions }: Entry, open: Actions['open']) {
  const photo = dishPhoto(card)
  const image = photo
    ? picture(photo.thumb)
    : card.preview
      ? picture(card.preview.url, '', 'model')
      : icon(BookOpen, 28)
  const node = button('catalog-item', null, () => open(card, portions))
  return photoCard(node, { subject: card.id, image, tone: photo?.tone, title: local(card.title), note })
}
function emptyNote(shelf: Shelf) {
  switch (shelf) {
    case 'history':
      return t(
        'No confirmed meals here yet.',
        'Wala pang nakumpirmang luto.',
        'Ancora nessun piatto confermato.',
      )
    case 'saved':
      return t(
        'Nothing saved yet. Tap the bookmark on a recipe.',
        'Wala pang naka-save. Pindutin ang bookmark sa resipe.',
        'Ancora niente. Tocca il segnalibro in una ricetta.',
      )
    default:
      return t('No matching recipes.', 'Walang katugmang resipe.', 'Nessuna ricetta corrispondente.')
  }
}
export function explorePage(kitchen: Kitchen, actions: Actions): Page {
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
      'Offline. Only recipes you have opened are available.',
      'Offline. Mga nabuksan na lang ang makikita.',
      'Offline. Sono disponibili solo le ricette già aperte.',
    ),
  )
  const cooking = (card: RecipeCard) =>
    kitchen.active.some(
      ({ snapshot: { recipe } }) => recipe.id === card.id && recipe.version === card.version,
    )
  const matching = () => {
    const words = query.value.trim().toLocaleLowerCase(language)
    return kitchen.cards.filter(
      (card) =>
        !card.ingredients.some((i) => excluded.has(i.ingredientId)) &&
        matches(valuesOf(card), choice) &&
        [local(card.title), card.author, card.cuisine, origin(card.country)]
          .join(' ')
          .toLocaleLowerCase(language)
          .includes(words),
    )
  }
  const entries = (): Entry[] => {
    const cards = matching()
    if (shelf === 'history')
      return kitchen.history.flatMap((meal) => {
        const card = cards.find((c) => c.id === meal.recipeId && c.version === meal.version)
        if (!card) return []
        const time = new Date(meal.completedAt).toLocaleString(language, {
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
        note: cooking(card) ? t('Still cooking', 'Niluluto pa', 'In preparazione') : origin(card.country),
      }))
  }
  const show = () => {
    const found = entries()
    offline.hidden = !kitchen.disconnected
    for (const option of shelves.children)
      if (option instanceof HTMLElement) pressed(option, option.dataset.shelf === shelf)
    results.replaceChildren(
      ...(found.length ? found.map((entry) => tile(entry, open)) : [el('p', 'quiet', emptyNote(shelf))]),
    )
    filter.update(found.length)
    kinds.update()
    note.hidden = shelf !== 'all' || !choice.type.has('special')
  }
  const filter = dishFilter({
    cards: kitchen.cards,
    choice,
    excluded,
    origin,
    changed: () => show(),
    // Rewriting the address keeps the view shareable without adding Back steps.
    closed: () => history.replaceState(history.state, '', address('#/explore', choice)),
  })
  const kinds = categories(kitchen.cards, choice)
  const note = el(
    'div',
    'fine',
    el(
      'p',
      '',
      t(
        'Kucino’s own picks. No chef made or approved them.',
        'Mga pili ng Kucino. Walang chef na gumawa o nag-apruba.',
        'Scelti da Kucino. Nessuno chef li ha creati o approvati.',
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
  const root = el(
    'main',
    'page explore',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', title)),
      el('div', 'search', glass(el('label', '', icon(Search, 18), query)), glass(filter.root)),
      shelves,
      kinds.root,
      note,
      offline,
      results,
    ),
    actions.bar('explore'),
  )
  show()
  return { root, title: `${title} · Kucino`, refresh: show, attached: kinds.reveal }
}
