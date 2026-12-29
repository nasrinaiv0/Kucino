import type { Level } from '../../../packages/contracts/health.ts'
import { partOn } from '../plans/state.ts'
import { button, el, fill, motion, t, writing } from '../ui.ts'
import { hueOf, levelOf } from './grade.ts'

const SVG = 'http://www.w3.org/2000/svg'
const percent = new Intl.NumberFormat(writing, { style: 'percent' })

/** The words of the model itself: it calls no food healthy, only less healthy than others. */
const called: Record<Level, () => string> = {
  good: () => t('Healthier', 'Mas masustansya', 'Più sano'),
  middling: () => t('In between', 'Katamtaman', 'Nella media'),
  poor: () => t('Less healthy', 'Hindi gaanong masustansya', 'Meno sano'),
}
/** "Health score 72%, healthier". The colour alone says nothing to someone who cannot see it. */
export const healthName = (score: number) =>
  `${fill(t('Health score {n}', 'Iskor sa kalusugan {n}', 'Punteggio salute {n}'), { n: percent.format(score / 100) })}, ${called[levelOf(score)]()}`

function circle(cls: string) {
  const node = document.createElementNS(SVG, 'circle')
  for (const [name, value] of Object.entries({ class: cls, cx: 20, cy: 20, r: 17.5, pathLength: 100 }))
    node.setAttribute(name, String(value))
  return node
}
/** A ring that is as full as the score is high, with the number inside. */
function ring(score: number) {
  const drawn = document.createElementNS(SVG, 'svg')
  drawn.setAttribute('viewBox', '0 0 40 40')
  drawn.setAttribute('aria-hidden', 'true')
  const full = circle('ring-full')
  full.style.strokeDasharray = `${score} 100`
  drawn.append(circle('ring-track'), full)
  const number = el('span', 'ring-number')
  number.setAttribute('aria-hidden', 'true')
  number.append(
    ...percent
      .formatToParts(score / 100)
      .map(({ type, value }) => (type === 'percentSign' ? el('span', 'sign', value) : value)),
  )
  return [drawn, number]
}
const coloured = <Node extends HTMLElement>(node: Node, score: number) => {
  node.style.setProperty('--hue', String(hueOf(score)))
  node.dataset.level = levelOf(score)
  return node
}
/** On a card, in the corner beside the name (shell/marks.ts). */
export const healthBadge = (score: number) =>
  coloured(el('span', 'health', ...ring(score), el('span', 'sr', healthName(score))), score)

/** Beside the name on a dish's own page. It leads to the nutrition facts, where it is explained. */
export function healthRing(score: number | null | undefined) {
  if (!score || !partOn('healthRing')) return null
  const node = button(
    'health large',
    healthName(score),
    () => {
      const facts = document.getElementById('nutrition')
      facts?.scrollIntoView({ behavior: motion() ? 'smooth' : 'instant', block: 'start' })
      facts?.focus({ preventScroll: true })
    },
    ...ring(score),
  )
  return coloured(node, score)
}
