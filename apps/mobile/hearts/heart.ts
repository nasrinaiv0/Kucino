import { animate } from 'motion/mini'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { heartsFull } from '../account/door.ts'
import type { Kitchen } from '../data.ts'
import { Heart } from '../icons.ts'
import { partOn } from '../plans/state.ts'
import { announce, button, el, icon, motion, pressed, t } from '../ui.ts'
import { peopleFor } from './ranking.ts'
import { count, spoken } from './tally.ts'

const SIZE = 25
/** Where the small hearts drift to: sideways, up, and how large they are by then. */
const DRIFT = [
  [-20, -30, 0.62],
  [2, -40, 0.78],
  [21, -28, 0.55],
] as const

function release(from: HTMLElement) {
  if (!motion()) return
  for (const [index, [x, y, size]] of DRIFT.entries()) {
    const one = el('span', 'heart-drift', icon(Heart, 13))
    from.append(one)
    const away = animate(
      one,
      {
        transform: ['translate(0, 0) scale(0.2)', `translate(${x}px, ${y}px) scale(${size})`],
        opacity: [0.95, 0],
      },
      { duration: 0.62 + index * 0.06, ease: [0.16, 1, 0.3, 1] },
    )
    void away.then(() => one.remove())
  }
}
/**
 * One heart does both things people mean by it: the dish is kept in their kitchen, and it counts
 * for everyone. It fills at the touch and empties again if the server could not be told.
 */
export function heart(kitchen: Kitchen, dish: () => RecipeCard | undefined) {
  const mark = el('span', 'heart-mark', icon(Heart, SIZE), icon(Heart, SIZE))
  const total = el('span', 'heart-total')
  const root = button('circle heart', '', () => void press(), mark, total)
  /** What was asked for, until the server has answered. */
  let asked: boolean | null = null
  let drawn = ''
  const refresh = () => {
    const card = dish()
    root.hidden = !card || !partOn('hearts')
    if (!card || root.hidden) return
    pressed(root, asked ?? kitchen.bookmarked(card.id, card.version))
    const people = peopleFor(kitchen.popular, card.id, 'loved')
    const token = `${card.id} ${people}`
    if (token === drawn) return
    const same = drawn.startsWith(`${card.id} `)
    drawn = token
    const love = t('Love this dish', 'Pusuan ang putahe', 'Mi piace questo piatto')
    const label = people ? `${love}. ${spoken('loved', people)}` : love
    root.setAttribute('aria-label', label)
    root.title = love
    total.replaceChildren(...(people ? [count(people)] : []))
    if (same && people && motion())
      animate(
        total,
        { transform: ['translateY(8px)', 'translateY(0px)'], opacity: [0, 1] },
        { duration: 0.34, ease: [0.16, 1, 0.3, 1] },
      )
  }
  async function press() {
    const card = dish()
    if (!card || asked !== null) return
    if (!kitchen.bookmarked(card.id, card.version) && heartsFull(kitchen.saved.length))
      return void import('../account/limit.ts').then((one) => one.heartsLimit())
    asked = !kitchen.bookmarked(card.id, card.version)
    if (asked) release(mark)
    refresh()
    try {
      const on = await kitchen.save(card)
      announce(
        on
          ? t('Loved and saved', 'Pinusuan at na-save', 'Ti piace. Salvato.')
          : t('Removed from saved', 'Inalis sa naka-save', 'Rimosso dai salvati'),
      )
    } catch {
      announce(
        t(
          'No connection. Try again later.',
          'Walang koneksyon. Subukan mamaya.',
          'Nessuna connessione. Riprova più tardi.',
        ),
      )
    } finally {
      asked = null
      refresh()
    }
  }
  refresh()
  return { root, refresh }
}
