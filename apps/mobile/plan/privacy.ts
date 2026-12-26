import type { Plan, Provider } from '../../../packages/contracts/plan.ts'
import { ShieldCheck } from '../icons.ts'
import { button, el, fill, icon, sheet, t } from '../ui.ts'
import { allowed, decide, letRead, NAMES, offerOf } from './consent.ts'

type Options = {
  /** Opens the question of whether a model may read typed messages. */
  ask: (provider: Provider) => void
  /** The answer changed, so everything that shows it is drawn again. */
  changed: () => void
}
/** What happens to what is asked for, one fact to a line. */
function explain() {
  const facts = [
    t(
      'Kucino’s server does the sums and keeps nothing.',
      'Ang server ng Kucino ang nagkukuwenta at wala itong itinatago.',
      'Il server di Kucino fa i conti e non conserva nulla.',
    ),
    t(
      'This device remembers your plan until you start over.',
      'Naaalala ng device ang plano mo hanggang magsimula kang muli.',
      'Questo dispositivo ricorda il piano finché non ricominci.',
    ),
    t(
      'Auto uses the clock and the country set on this device, never your location.',
      'Orasan at bansang naka-set sa device ang gamit ng Awto, hindi ang lokasyon mo.',
      'Auto usa l’ora e il paese impostato sul dispositivo, mai la tua posizione.',
    ),
    t(
      'A child counts as half an adult.',
      'Kalahati ng matanda ang bilang ng isang bata.',
      'Un bambino conta come mezzo adulto.',
    ),
  ]
  const { body } = sheet(t('How this works', 'Paano ito gumagana', 'Come funziona'), 'plan-sheet')
  body.append(el('ul', 'facts', ...facts.map((fact) => el('li', '', fact))))
}
/**
 * What happens to what is typed, before the first answer and after every one: the one fact
 * that matters in a line, and the rest a tap away. Where a language model reads messages, its
 * name and the company it goes to are always in view, with the way to stop.
 */
export function privacy({ ask, changed }: Options) {
  const how = button(
    'plain plan-private',
    null,
    explain,
    icon(ShieldCheck, 18),
    el(
      'span',
      '',
      t(
        'Only this device remembers your plan',
        'Device mo lang ang nakaaalala sa plano mo',
        'Solo questo dispositivo ricorda il piano',
      ),
    ),
  )
  const who = el('p', 'quiet plan-reader')
  let press = () => {}
  const turn = button('plain', null, () => press(), '')
  const root = el('div', 'plan-privacy', how, who, turn)
  return {
    root,
    /** `plan` is the last answer, which says whether this server runs a model and who read. */
    update(plan: Plan | null) {
      const offer = offerOf(plan)
      // A yes given earlier counts until an answer shows that this server runs no model.
      const yes = !plan || offer ? allowed() : undefined
      who.hidden = !yes
      turn.hidden = !yes && !offer
      // Words about a yes that was taken back are not left behind, even out of sight.
      if (!yes) who.textContent = ''
      if (yes) {
        who.textContent =
          plan?.reader === 'model'
            ? fill(
                t(
                  '{model} by {company} read your last message. Kucino did the sums.',
                  'Binasa ng {model} ng {company} ang huli mong mensahe. Kucino ang nagkuwenta.',
                  '{model} di {company} ha letto il tuo ultimo messaggio. I conti li ha fatti Kucino.',
                ),
                NAMES[yes],
              )
            : fill(
                t(
                  'What you type here goes to {model} by {company}.',
                  'Pumupunta sa {model} ng {company} ang tina-type mo rito.',
                  'Ciò che scrivi qui va a {model} di {company}.',
                ),
                NAMES[yes],
              )
        turn.textContent = fill(
          t(
            'Stop sending to {company}',
            'Ihinto ang pagpapadala sa {company}',
            'Smetti di inviare a {company}',
          ),
          NAMES[yes],
        )
        press = () => {
          decide('no')
          changed()
        }
      } else if (offer) {
        turn.textContent = letRead(offer.provider)
        press = () => ask(offer.provider)
      }
    },
  }
}
