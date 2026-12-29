/**
 * What stands beside the questions where the window is wide enough for two panes: the dishes
 * themselves, large, to swipe through and to open. Nothing of it is made on a phone.
 */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { deck } from '../home/deck.ts'
import { CookingPot } from '../icons.ts'
import { chosenMeat } from '../meats/choice.ts'
import { gather } from '../meats/family.ts'
import { onRoom, panes } from '../shell/room.ts'
import { action, el, local, t } from '../ui.ts'

type Actions = { open: (card: RecipeCard) => void; origin: (country: string) => string }

export function shopWindow(kitchen: Kitchen, { open, origin }: Actions) {
  const name = el('h2', '')
  const place = el('p', '')
  const root = el('section', 'counter plan-window')
  let cards: RecipeCard[] = []
  let at = 0
  let row: ReturnType<typeof deck> | null = null
  let wanted = true
  function face(index: number) {
    at = index
    const card = cards[index]
    if (!card) return
    name.textContent = local(card.title)
    place.textContent = origin(card.country)
  }
  function fill() {
    root.hidden = !wanted || panes() < 2
    if (root.hidden || row) return
    cards = gather(kitchen.cards, chosenMeat())
    if (!cards.length) return
    const label = t('Dishes', 'Mga putahe', 'Piatti')
    row = deck(cards, at, label, face, open, (card) => origin(card.country))
    const see = action(t('See recipe', 'Tingnan ang resipe', 'Vedi ricetta'), CookingPot, () => {
      const card = cards[at]
      if (card) open(card)
    })
    face(at)
    root.replaceChildren(row.root, el('div', 'counter-text', el('div', 'facing', name, place), see))
    if (root.isConnected) row.settle()
  }
  const quiet = onRoom(fill)
  return {
    root,
    /** Shown while there is no answer yet, and out of its way after that. */
    update(show: boolean) {
      wanted = show
      fill()
    },
    settle: () => row?.settle(),
    dispose() {
      quiet()
      row?.dispose()
    },
  }
}
