import { animate } from 'motion/mini'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { warned } from '../diet/sign.ts'
import { dishFace } from '../home/face.ts'
import { photoCard } from '../shell/card.ts'
import { marksOf } from '../shell/marks.ts'
import { segmented } from '../shell/segments.ts'
import { button, el, local, motion, pressed, t, writing } from '../ui.ts'
import { MEASURES, type Measure, type Ranked, ranking } from './ranking.ts'
import { tally } from './tally.ts'

const names = (): Record<Measure, string> => ({
  loved: t('Most loved', 'Pinakagusto', 'Più amati'),
  cooked: t('Top cooked', 'Pinakaniluluto', 'Più cucinati'),
  both: t('Best choice', 'Pinakamahusay', 'Scelta migliore'),
})
/**
 * The three dishes people love, cook, and love after cooking. It shows what people really did,
 * so it is not there at all until enough of them did something.
 */
export function topDishes(kitchen: Kitchen, cards: RecipeCard[], open: (card: RecipeCard) => void) {
  const title = el('h2', '')
  const tabs = el('div', 'top-tabs')
  const why = el(
    'p',
    'quiet',
    t(
      'Cooked and loved by the same people.',
      'Niluto at nagustuhan ng iisang mga tao.',
      'Cucinati e amati dalle stesse persone.',
    ),
  )
  const list = el('ol', 'top-three')
  const root = el('section', 'top-dishes', el('div', 'section-top', title), tabs, list, why)
  let ready = new Map<Measure, Ranked<RecipeCard>[]>()
  let chosen: Measure = 'loved'
  let drawn = ''

  const place = ({ card, place }: Ranked<RecipeCard>) => {
    const look = dishFace(card)
    const number = el('b', 'top-place', new Intl.NumberFormat(writing).format(place))
    const node = photoCard(
      button('top-card', null, () => open(card)),
      {
        subject: card.id,
        image: look?.image,
        behind: look?.behind,
        tone: look?.tone,
        title: local(card.title),
        note: warned(card, tally(kitchen.popular, card.id, chosen)),
        // Three abreast on a phone leave no room for a ring beside the numbers.
        marks: marksOf(card.id, undefined),
      },
    )
    node.querySelector('.melt')?.after(number)
    return el('li', '', node)
  }
  /** `from` is the side the new dishes come from: where their name stands in the row. */
  const show = (from = 0) => {
    const items = (ready.get(chosen) ?? []).map(place)
    list.replaceChildren(...items)
    why.hidden = chosen !== 'both'
    for (const tab of tabs.querySelectorAll('button')) pressed(tab, tab.dataset.measure === chosen)
    if (!from || !motion()) return
    for (const [index, item] of items.entries())
      animate(
        item,
        { transform: [`translateX(${from * 16}px)`, 'translateX(0px)'], opacity: [0, 1] },
        { duration: 0.42, delay: index * 0.045, ease: [0.16, 1, 0.3, 1] },
      )
  }
  const row = (label: Record<Measure, string>) => {
    const parts = [...ready.keys()].map((measure) => {
      const tab = button(
        '',
        null,
        () => {
          if (measure === chosen) return
          const side = MEASURES.indexOf(measure) > MEASURES.indexOf(chosen) ? 1 : -1
          chosen = measure
          show(document.documentElement.dir === 'rtl' ? -side : side)
        },
        label[measure],
      )
      tab.dataset.measure = measure
      return tab
    })
    return segmented(el('div', 'segments', ...parts))
  }
  const refresh = () => {
    ready = new Map(
      MEASURES.flatMap((measure) => {
        const first = ranking(kitchen.popular, cards, measure)
        return first.length ? [[measure, first] as const] : []
      }),
    )
    root.hidden = !ready.size
    const token = JSON.stringify(
      [...ready].map(([m, r]) => [m, r.map(({ card, people }) => [card.id, people])]),
    )
    if (token === drawn) return
    drawn = token
    const [first] = ready.keys()
    if (!ready.has(chosen) && first) chosen = first
    const label = names()
    // One list needs no tabs: its own name is the heading.
    const several = ready.size > 1
    title.textContent = several
      ? t('Everyone’s favourites', 'Paborito ng lahat', 'I preferiti di tutti')
      : label[chosen]
    tabs.replaceChildren(...(several ? [row(label)] : []))
    show()
  }
  refresh()
  return { root, refresh }
}
