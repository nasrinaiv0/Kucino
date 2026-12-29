import type { ServedDraft } from '../../../packages/contracts/draft.ts'
import { minutes, quantityLabel } from '../amounts.ts'
import { markHeld } from '../facts/held.ts'
import { nutritionFacts } from '../facts/nutrition.ts'
import { CookingPot } from '../icons.ts'
import { stepper } from '../shell/stepper.ts'
import { action, announce, button, type Child, el, fill, t } from '../ui.ts'

/** Asks the server for the recipe, for this many people or for as many as it was written for. */
export type Serve = (people?: number) => Promise<ServedDraft>
const MOST = 24
/** About as tall as what comes, so the page does not jump when it does. */
const LINES = 8

const time = (label: string, value: number) =>
  value > 0 && el('span', '', fill(label, { time: minutes(value) }))
const times = ({ minutes: taken, rest }: ServedDraft) =>
  'total' in taken
    ? el('div', 'metadata', el('span', '', minutes(taken.total)), rest && el('span', '', rest))
    : el(
        'div',
        'metadata',
        time(t('Prep {time}', 'Paghahanda {time}', 'Preparazione {time}'), taken.prep),
        time(t('Cook {time}', 'Luto {time}', 'Cottura {time}'), taken.cook),
        time(t('Wait {time}', 'Hintay {time}', 'Attesa {time}'), taken.wait),
      )
/** What the book says one serving holds. It stays the same however many are cooked. */
const facts = ({ nutrition, serves, health }: ServedDraft) =>
  nutrition &&
  nutritionFacts({
    ...nutrition,
    ...{ servings: serves, estimated: false, atLeast: [], uncounted: [], similar: [] },
    scored: !!health,
  })
const shopping = ({ parts }: ServedDraft) =>
  parts.flatMap(({ name, lines }) => [
    name && el('h3', '', name),
    el(
      'ul',
      'needs',
      ...lines.map(({ food, how, measurement, held }) => {
        const need = el('span', 'need', el('strong', '', food), how && el('small', '', how))
        const row = el('li', '', need, el('span', 'amount', measurement))
        markHeld(row, need, held)
        return row
      }),
    ),
  ])
const cooking = ({ steps }: ServedDraft) =>
  el(
    'ol',
    'instructions',
    ...steps.map((step, i) =>
      el(
        'li',
        '',
        el('span', 'number', String(i + 1)),
        el('div', 'body', el('p', '', step.text), !!step.minutes && el('p', 'quiet', minutes(step.minutes))),
      ),
    ),
  )

/**
 * The recipe of a dish from a menu. The server works the amounts out; this only shows them. With
 * something to `ask` first it stays closed, and is not even fetched, until that is answered.
 */
export function menuRecipe(
  serve: Serve,
  raw: Child,
  from: (place: string) => void,
  ask?: (go: () => void) => void,
) {
  const needs = el('div', 'all-needs')
  const rest = el('div', 'rest')
  const told = el('p', 'quiet')
  const root = el('section', 'menu-recipe')
  let asked = 0
  let left = false
  /** Amounts change in place. Nothing else on the page moves, and an older answer never wins. */
  async function change(people: number) {
    const turn = ++asked
    needs.setAttribute('aria-busy', 'true')
    try {
      const data = await serve(people)
      if (turn !== asked || left) return
      needs.replaceChildren(...shopping(data).filter((part) => part !== null))
      told.hidden = people === data.serves
      announce(t('Amounts changed', 'Nabago ang mga dami', 'Quantità aggiornate'))
    } catch {
      if (turn !== asked || left) return
      announce(
        t('No connection. Try again.', 'Walang koneksyon. Subukan ulit.', 'Nessuna connessione. Riprova.'),
      )
    } finally {
      if (turn === asked) needs.removeAttribute('aria-busy')
    }
  }
  function show(data: ServedDraft) {
    const people = stepper({
      label: t('Number of servings', 'Bilang ng hain', 'Numero di porzioni'),
      ...{ value: data.serves, least: 1, most: MOST, step: 1, show: String },
      read: (text) => (/^\d{1,4}$/.test(text.trim()) ? Number(text) : null),
      change: (value) => void change(value),
    })
    told.textContent = fill(
      t(
        'Numbers inside the steps are for {n}.',
        'Para sa {n} ang mga bilang sa mga hakbang.',
        'I numeri nei passaggi sono per {n}.',
      ),
      { n: data.serves },
    )
    told.hidden = true
    needs.replaceChildren(...shopping(data).filter((part) => part !== null))
    rest.replaceChildren(
      el('h2', '', t('Steps', 'Mga hakbang', 'Passaggi')),
      told,
      cooking(data),
      el('p', 'keep-safe', data.safety),
      ...(data.drink ? [el('h2', '', t('To drink', 'Inumin', 'Da bere')), el('p', '', data.drink)] : []),
      ...[facts(data)].filter((part) => part !== null),
      el(
        'p',
        'quiet',
        t(
          'New recipe. Nobody at Kucino has cooked it yet.',
          'Bagong resipe. Wala pang nakapagluto nito sa Kucino.',
          'Ricetta nuova. A Kucino nessuno l’ha ancora cucinata.',
        ),
      ),
      ...(data.book ? [el('p', 'quiet', `“${data.book}”`)] : []),
    )
    if (data.place) from(data.place)
    root.replaceChildren(
      el('p', 'summary', data.about),
      times(data),
      el('div', 'section-top', el('h2', '', t('Ingredients', 'Mga sangkap', 'Ingredienti')), people.root),
      ...(data.portion ? [el('p', 'quiet one', `${quantityLabel(data.serves, '1')}: ${data.portion}`)] : []),
      ...[raw].filter((part) => part instanceof Node),
      needs,
      rest,
    )
    root.removeAttribute('aria-busy')
  }
  async function load() {
    root.setAttribute('aria-busy', 'true')
    root.replaceChildren(...Array.from({ length: LINES }, () => el('span', 'bone')))
    try {
      const data = await serve()
      if (!left) show(data)
    } catch {
      if (left) return
      root.removeAttribute('aria-busy')
      root.replaceChildren(
        el(
          'p',
          'quiet',
          t('No connection. Try again.', 'Walang koneksyon. Subukan ulit.', 'Nessuna connessione. Riprova.'),
        ),
        button('small-action', null, () => void load(), t('Try again', 'Subukan ulit', 'Riprova')),
      )
    }
  }
  if (ask) {
    const open = () => {
      root.tabIndex = -1
      void load()
      root.focus({ preventScroll: true })
    }
    root.append(action(t('See recipe', 'Tingnan ang resipe', 'Vedi ricetta'), CookingPot, () => ask(open)))
  } else void load()
  return {
    root,
    dispose() {
      left = true
    },
  }
}
