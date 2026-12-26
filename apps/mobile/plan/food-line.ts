/**
 * One line that says what this person cannot eat, likes and wants, in marks and few words.
 * It is a button: pressing it opens the sheet where all of that is set.
 */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { allergenName } from '../facts/allergy.ts'
import { ChartPie, ChevronRight, type Glyph, Heart, WarningCircle } from '../icons.ts'
import { button, el, fill, icon, inSentence, t, writing } from '../ui.ts'
import type { Food } from './food.ts'
import { balanceName, foodSheet, foodTitle } from './food-sheet.ts'
import { shownIn } from './pictures.ts'
import { count } from './words.ts'

type Options = {
  cards: () => readonly RecipeCard[]
  food: () => Food
  change: (next: Food) => void
}
/** More names than this and the line would be a list. The sheet shows them all. */
const MOST = 3

/** "Milk, egg or fish". A list that was cut short, "milk, egg, +4", has no word before its end. */
function short(names: string[], type: 'disjunction' | 'conjunction') {
  const unique = [...new Set(names)]
  if (unique.length <= MOST) return new Intl.ListFormat(writing, { type }).format(unique)
  const shown = unique.slice(0, MOST - 1)
  const rest = `+${count(unique.length - shown.length)}`
  return new Intl.ListFormat(writing, { type: 'unit' }).format([...shown, rest])
}
export function foodLine({ cards, food, change }: Options) {
  const said = el('span', 'food-said')
  const open = () => foodSheet(food(), cards(), change)
  const root = button('food-line', null, open, said, icon(ChevronRight, 16))
  const part = (glyph: Glyph, text: string) => el('span', 'food-part', icon(glyph, 20), el('span', '', text))
  return {
    root,
    open,
    update() {
      const find = shownIn(cards())
      const { allergies, avoid, like, balance } = food()
      const names = (ids: string[]) => ids.flatMap((id) => find(id)?.name ?? []).map(inSentence)
      const out = [...allergies.map((name) => inSentence(allergenName(name))), ...names(avoid)]
      const liked = names(like)
      const parts = [
        out.length > 0 &&
          part(
            WarningCircle,
            fill(t('No {foods}', 'Walang {foods}', 'Senza {foods}'), { foods: short(out, 'disjunction') }),
          ),
        liked.length > 0 &&
          part(
            Heart,
            fill(t('You like {foods}', 'Gusto mo ang {foods}', 'Ti piace: {foods}'), {
              foods: short(liked, 'conjunction'),
            }),
          ),
        balance && part(ChartPie, balanceName()),
      ].filter((one) => one !== false)
      said.replaceChildren(...(parts.length ? parts : [part(Heart, foodTitle())]))
    },
  }
}
