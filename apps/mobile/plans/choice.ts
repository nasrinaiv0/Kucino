import { animate } from 'motion/mini'
import { el, motion, t } from '../ui.ts'
import type { Offer } from './view.ts'
import { perTime, planName } from './words.ts'

/** One line for each plan. The mark behind the chosen one slides from line to line. */
export function choiceOf(
  offers: readonly [Offer, ...Offer[]],
  chosen: Offer['plan'],
  chose: (plan: Offer['plan']) => void,
) {
  const root = el('fieldset', 'plan-choice', el('legend', 'sr', t('Plan', 'Plan', 'Piano')))
  const lines = offers.map((offer) => {
    const radio = el('input', 'plan-radio')
    radio.type = 'radio'
    radio.name = 'plan'
    radio.value = offer.plan
    radio.checked = offer.plan === chosen
    const line = el(
      'label',
      'plan-line',
      radio,
      el('span', 'plan-name', planName(offer)),
      el('span', 'plan-price', el('b', '', offer.price), el('small', '', perTime(offer))),
    )
    radio.addEventListener('change', () => {
      const from = root.querySelector('.plan-line.on')
      if (from instanceof HTMLElement) slide(from, line)
      for (const one of lines) one.classList.toggle('on', one === line)
      chose(offer.plan)
    })
    line.classList.toggle('on', radio.checked)
    return line
  })
  root.append(...lines)
  return root
}
/** The mark belongs to the new line at once and starts where the old one was. */
function slide(from: HTMLElement, to: HTMLElement) {
  if (!motion() || from === to) return
  const mark = el('span', 'plan-mark')
  const away = from.offsetTop - to.offsetTop
  to.prepend(mark)
  to.classList.add('sliding')
  const done = () => {
    mark.remove()
    to.classList.remove('sliding')
  }
  animate(
    mark,
    { transform: [`translateY(${away}px)`, 'translateY(0px)'] },
    { type: 'spring', stiffness: 300, damping: 28 },
  ).then(done, done)
}
