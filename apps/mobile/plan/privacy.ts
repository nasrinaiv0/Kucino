import type { Plan, Provider } from '../../../packages/contracts/plan.ts'
import { ShieldCheck } from '../icons.ts'
import { button, el, fill, icon, link, pieces, sheet, t, writing } from '../ui.ts'
import { allowed, decide, letRead, NAMES, offerOf } from './consent.ts'

type Options = {
  /** Opens the question of whether a model may read typed messages. */
  ask: (provider: Provider) => void
  /** The answer changed, so everything that shows it is drawn again. */
  changed: () => void
}
/** What "balanced" means here, and who says so. The ranges come with every answer. */
function balanced({ range, source }: Plan['balance']) {
  const percent = new Intl.NumberFormat(writing, { style: 'percent' })
  const span = ({ min, max }: { min: number; max: number }) => percent.formatRange(min / 100, max / 100)
  return el(
    'li',
    '',
    ...pieces(
      t(
        'Balanced: {protein} of the energy from protein, {carbs} from carbs, {fat} from fat. A guide for adults: {source}.',
        'Balanse: {protein} ng enerhiya mula sa protina, {carbs} sa carbs, {fat} sa taba. Gabay para sa matatanda: {source}.',
        'Equilibrato: {protein} dell’energia da proteine, {carbs} da carboidrati, {fat} da grassi. Una guida per adulti: {source}.',
      ),
      {
        protein: span(range.protein),
        carbs: span(range.carbs),
        fat: span(range.fat),
        source: link(source.url, 'US National Academies'),
      },
    ),
  )
}
/** What happens to what is asked for, one fact to a line. */
function explain(plan: Plan | null) {
  const facts = [
    t(
      'Your answers, allergies and diet too, go to Kucino’s server for the sums. It keeps nothing.',
      'Ipinapadala sa server ng Kucino ang mga sagot mo, pati allergy at diyeta, para magkuwenta. Wala itong itinatago.',
      'Le tue risposte, anche allergie e dieta, vanno al server di Kucino per i conti. Non conserva nulla.',
    ),
    t(
      'This device remembers your plan until you start over.',
      'Naaalala ng device ang plano mo hanggang magsimula kang muli.',
      'Questo dispositivo ricorda il piano finché non ricominci.',
    ),
    t(
      'Only this device remembers your allergies and favourites, until you remove them.',
      'Device mo lang ang nakaaalala sa allergy at mga paborito mo, hanggang alisin mo.',
      'Solo questo dispositivo ricorda allergie e preferiti, finché non li togli.',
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
  // An answer kept by an older version of the app does not say what balanced means.
  const range: Plan['balance'] | undefined = plan?.balance
  body.append(el('ul', 'facts', ...facts.map((fact) => el('li', '', fact)), range && balanced(range)))
}
/**
 * What happens to what is typed, before the first answer and after every one: the one fact
 * that matters in a line, and the rest a tap away. Where a language model reads messages, its
 * name and the company it goes to are always in view, with the way to stop.
 */
export function privacy({ ask, changed }: Options) {
  let last: Plan | null = null
  const how = button(
    'plain plan-private',
    null,
    () => explain(last),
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
      last = plan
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
