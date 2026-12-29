/** What must be said before anything else about a dish: that it can poison, or has alcohol in it. */
import type { Alcohol } from '../../../packages/domain/alcohol.ts'
import type { Poison } from '../../../packages/domain/danger.ts'
import { shelves } from '../explore/facets.ts'
import { type Glyph, Warning, Wineglass } from '../icons.ts'
import { afterClose } from '../shell/after.ts'
import { button, el, icon, sheet, t } from '../ui.ts'

/** What in the dish is poisonous, in one line. */
function poisonLine(poison: Poison) {
  switch (poison) {
    case 'cassava':
      return t(
        'Raw cassava sets free cyanide.',
        'Naglalabas ng cyanide ang hilaw na kamoteng kahoy.',
        'La manioca cruda libera cianuro.',
      )
    case 'ackee':
      return t('Unripe ackee is poisonous.', 'Nakalalason ang hilaw na ackee.', 'L’ackee acerbo è velenoso.')
    case 'fiddlehead':
      return t(
        'Undercooked fiddleheads make people ill.',
        'Nakakasakit ang usbong ng pako na kulang sa luto.',
        'I germogli di felce poco cotti fanno star male.',
      )
  }
}
const containsAlcohol = () => t('Contains alcohol', 'May alkohol', 'Contiene alcol')
const adultsOnly = () => t('Adults only', 'Para sa matatanda lang', 'Solo per adulti')

function tile(kind: string, mark: Glyph, title: string, ...lines: string[]) {
  const heading = el('h2', '', icon(mark, 20), el('span', '', title))
  heading.id = `heed-${kind}`
  const root = el('section', `heed ${kind}`, heading, ...lines.map((line) => el('p', '', line)))
  root.setAttribute('aria-labelledby', heading.id)
  return root
}
/** The reddish tile, under the name of the dish. Screen readers say it as soon as the page is there. */
export function dangerNotice(poison: Poison | undefined) {
  if (!poison) return null
  const root = tile(
    'poison',
    Warning,
    t('Danger: poisonous', 'Panganib: nakalalason', 'Pericolo: velenoso'),
    poisonLine(poison),
    t(
      'Do not cook this without an expert.',
      'Huwag itong lutuin nang walang eksperto.',
      'Non cucinarlo senza un esperto.',
    ),
  )
  root.setAttribute('role', 'alert')
  return root
}
/** The yellowish tile. A drink that is only mixed says too that it is for adults. */
export function alcoholNotice(alcohol: Alcohol | undefined) {
  if (!alcohol) return null
  return tile(
    'alcohol',
    Wineglass,
    alcohol === 'drink' ? `${containsAlcohol()} · ${adultsOnly()}` : containsAlcohol(),
    t(
      'Not for children or during pregnancy.',
      'Hindi para sa bata o buntis.',
      'Non adatto ai bambini e in gravidanza.',
    ),
    // A drink never saw the fire, so there is nothing to say about cooking.
    ...(alcohol === 'drink'
      ? []
      : [
          t(
            'Cooking does not remove all of it.',
            'Hindi naaalis ng pagluluto ang lahat ng ito.',
            'La cottura non lo elimina del tutto.',
          ),
        ]),
  )
}
/** Why there is no recipe yet. */
export const expertFirst = () =>
  t(
    'The recipe opens when a food expert has checked it.',
    'Magbubukas ang resipe kapag nasuri na ito ng eksperto sa pagkain.',
    'La ricetta si apre quando un esperto di alimenti l’ha controllata.',
  )
/** On a card: the triangle and one word, with nothing behind them. */
export const dangerSign = () =>
  el('span', 'caution danger-sign', icon(Warning, 16), el('span', '', t('Danger', 'Panganib', 'Pericolo')))
/** On a card: only the glass, among the other marks (shell/marks.ts). */
export function alcoholBadge(alcohol: Alcohol | undefined) {
  if (!alcohol) return null
  return el('span', 'glass-mark', icon(Wineglass, 20), el('span', 'sr', containsAlcohol()))
}
/** Kucino never puts a dangerous dish, or a drink with alcohol, before someone who did not look for it. */
export function proposable(recipe: string) {
  const { danger, alcohol } = shelves[recipe] ?? {}
  return !danger && alcohol !== 'drink'
}
/**
 * Asks before a dangerous dish is cooked, and goes on only when an expert is there. Any other dish
 * goes on at once. The way back has the focus, so a hurried Enter starts nothing.
 */
export function withExpert(poison: Poison | undefined, go: () => void) {
  if (!poison) return go()
  const panel = sheet(
    t('Only with an expert', 'May kasama dapat na eksperto', 'Solo con un esperto'),
    'set-sheet expert-sheet',
  )
  const there = button(
    'primary',
    null,
    () => afterClose(panel, go),
    t('An expert is with me', 'May kasama akong eksperto', 'Un esperto è con me'),
  )
  const back = button('secondary', null, () => panel.close(), t('Go back', 'Bumalik', 'Torna indietro'))
  panel.body.append(el('p', '', poisonLine(poison)), there, back)
  back.focus({ preventScroll: true })
}
