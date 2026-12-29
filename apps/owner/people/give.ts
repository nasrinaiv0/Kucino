import type { OwnerPerson } from '../../../packages/contracts/owner.ts'
import { ask } from '../api.ts'
import { dayOf, longDay, readDay } from '../dates.ts'
import { busy, button, el, isBusy, line } from '../dom.ts'
import { choice, field } from '../fields.ts'
import { sheet } from '../overlay.ts'
import * as reads from '../reads.ts'
import { TROUBLE } from '../words.ts'
import { endOf, SPANS, type Span } from './plan.ts'

const DAY = 86_400_000
/** A gift may end in ten years at the latest. */
const LONGEST = 3649 * DAY

/** How long the gift is to be good for, and the one button that gives it. */
export function giveSheet(person: OwnerPerson, done: (person: OwnerPerson) => void) {
  const again = person.plan === 'premium'
  const { body, foot, close } = sheet(again ? 'Change the end' : 'Give Premium')
  const today = new Date()
  let span: Span = 'month'
  const day = field('Last day', 'date', {
    min: dayOf(today),
    max: dayOf(new Date(today.getTime() + LONGEST)),
  })
  const ends = line('ends')
  const said = line('said wrong')
  const draw = () => {
    day.node.hidden = span !== 'day'
    said.textContent = ''
    const end = endOf(span, readDay(day.input.value), new Date())
    ends.textContent =
      end.kind === 'at'
        ? `Until ${longDay(end.until)}`
        : end.kind === 'never'
          ? 'Until you end it'
          : 'Choose the last day'
  }
  const spans = choice<Span>(
    'For how long',
    SPANS,
    (key) => {
      span = key
      draw()
      if (key === 'day') day.input.focus()
    },
    'rows',
  )
  spans.show(span)
  day.input.addEventListener('input', draw)
  const give = button(
    'main',
    async () => {
      const end = endOf(span, readDay(day.input.value), new Date())
      if (isBusy(give)) return
      if (end.kind === 'missing') {
        said.textContent = 'Choose a day that is still to come.'
        return day.input.focus()
      }
      const until = end.kind === 'at' ? end.until.toISOString() : null
      const asked = ask(reads.person, `people/${person.id}/plan`, { method: 'PUT', body: { until } })
      const answer = await busy(give, asked)
      if (answer.kind === 'refused') {
        said.textContent = TROUBLE[answer.code]
        return
      }
      close()
      done(answer.value)
    },
    again ? 'Change the end' : 'Give Premium',
  )
  body.append(el('p', 'quiet address', person.email), spans.node, day.node)
  foot.append(ends, said, give)
  draw()
}
