/**
 * The dishes in 3D, large, on the first side of the chat: the same table as on a recipe, to turn,
 * to take apart and to swipe through. Only where the window has two panes, and only for dishes
 * with a model of their own. Without a connection there is none, and the pictures stay.
 */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Kitchen } from '../data.ts'
import { halalMark } from '../halal/about.ts'
import { el, local } from '../ui.ts'
import { Viewer } from '../viewer/index.ts'

type Told = {
  /** Another dish came to the front, by a swipe. */
  turned: (index: number) => void
  /** There is no 3D to be had now. */
  failed: () => void
}
const named = (card: RecipeCard | undefined) =>
  card ? { id: card.id, title: local(card.title), image: card.preview?.url ?? null } : null

export function liveTable(kitchen: Pick<Kitchen, 'detail'>, { turned, failed }: Told) {
  const root = el('div', 'plan-live')
  let cards: RecipeCard[] = []
  let at = 0
  let turn = 0
  let viewer: Viewer | null = null
  const around = (delta: number) => (cards.length > 1 ? (at + delta + cards.length) % cards.length : -1)
  async function place() {
    const card = cards[at]
    if (!card) return
    const mine = ++turn
    try {
      const data = await kitchen.detail(card)
      if (mine !== turn) return
      const next = new Viewer(data, card.preview, {
        step,
        previous: named(cards[around(-1)]),
        next: named(cards[around(1)]),
        position: { index: at, total: cards.length },
        mark: halalMark(card),
        select() {},
        fallback() {},
      })
      viewer?.dispose()
      viewer = next
      root.replaceChildren(next.root)
    } catch {
      if (mine === turn) failed()
    }
  }
  function step(delta: number) {
    go(around(delta))
    turned(at)
  }
  function go(index: number) {
    if (index < 0 || index === at) return
    at = index
    void place()
  }
  return {
    root,
    go,
    show(next: RecipeCard[], index: number) {
      cards = next
      at = index
      void place()
    },
    dispose() {
      turn++
      viewer?.dispose()
      viewer = null
    },
  }
}
export type Live = ReturnType<typeof liveTable>
