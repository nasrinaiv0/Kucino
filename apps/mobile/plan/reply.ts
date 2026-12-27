import type { Plan } from '../../../packages/contracts/plan.ts'
import { allergenName } from '../facts/allergy.ts'
import { fill, inSentence, t } from '../ui.ts'
import { NAMES, offerOf } from './consent.ts'
import { dayLines } from './daily.ts'
import { headline } from './headline.ts'
import { homeLines } from './larder.ts'
import type { Step } from './steps.ts'
import { wishLines } from './wishes.ts'
import { listed, quoted } from './words.ts'

/** What the person just did: typed a line, took a step Kucino offered, or neither. */
export type Said = {
  typed: string | null
  step: Step | null
  /** How many meals the day's menu held before this answer, where a line or a step led to it. */
  courses: number
  /** Foods Kucino cannot check, which this person chose to go on without. */
  unchecked: string[]
}
type Title = (recipeId: string) => string
/** Kucino has looked for the allergens on its list only. Any other food is named, and nothing is promised. */
const cannotCheck = (words: string[]) =>
  fill(
    t(
      'I cannot check {words}. Read every label.',
      'Hindi ko masusuri ang {words}. Basahin ang bawat label.',
      'Non posso verificare {words}. Leggi ogni etichetta.',
    ),
    { words: listed(words.map(quoted)) },
  )

/** What was left out and what could not be, with the cautions that go with each. */
export function leftOut(plan: Plan, { step, unchecked }: Said) {
  const read = plan.understood
  const lines: string[] = []
  const named = read?.avoid?.map(({ word }) => word) ?? []
  if (read?.uncertified)
    lines.push(
      t(
        'No pork. Kucino cannot check halal or kosher, so look for the mark.',
        'Walang baboy. Hindi masusuri ng Kucino ang halal o kosher, kaya hanapin ang tatak.',
        'Senza maiale. Kucino non può verificare halal o kosher: cerca il marchio.',
      ),
    )
  // Pork has just been said. An allergy named beside the diet still gets its own caution.
  const left = read?.uncertified ? named.filter((word) => word !== 'pork') : named
  // An allergen stands for every food that holds it, so it goes by its own name.
  const allergens = read?.allergens?.map((name) => inSentence(allergenName(name))) ?? []
  // With no dish left, the first line has said it already.
  if (allergens.length && (plan.dishes.length || plan.unclear || !plan.request.budget))
    lines.push(
      fill(
        t(
          'I left out dishes that have or may have {foods}. Always read the label.',
          'Inalis ko ang mga putaheng may o maaaring may {foods}. Basahin lagi ang label.',
          'Ho tolto i piatti che hanno o possono avere {foods}. Leggi sempre l’etichetta.',
        ),
        { foods: listed(allergens) },
      ),
    )
  if (read?.allergy && !allergens.length && left.length)
    lines.push(
      fill(
        t(
          'I left out dishes with {foods}. Always read the label.',
          'Inalis ko ang mga putaheng may {foods}. Basahin lagi ang label.',
          'Ho tolto i piatti con {foods}. Leggi sempre l’etichetta.',
        ),
        { foods: listed(left) },
      ),
    )
  else if (left.length || step?.food)
    lines.push(
      fill(t('Left out: {foods}.', 'Inalis: {foods}.', 'Esclusi: {foods}.'), {
        foods: left.length ? listed(left) : (step?.food ?? ''),
      }),
    )
  const unknown = read?.unknown?.filter(Boolean) ?? []
  if (unknown.length && !read?.allergy)
    lines.push(
      fill(
        t(
          'I do not know {words}. Check each recipe.',
          'Hindi ko kilala ang {words}. Tingnan ang bawat resipe.',
          'Non conosco {words}. Controlla ogni ricetta.',
        ),
        { words: listed(unknown.map(quoted)) },
      ),
    )
  const cannot = [...(read?.allergy ? unknown : []), ...unchecked]
  if (cannot.length) lines.push(cannotCheck(cannot))
  return lines
}
/** Kucino's answer in words. It repeats what the server worked out and adds no number of its own. */
export function reply(plan: Plan, said: Said, title: Title): string[] {
  const { understood: read, request } = plan
  const lines: string[] = []
  const offer = offerOf(plan)
  // A model that was asked and gave nothing usable is said, not hidden behind the rules' answer.
  if (offer?.failed)
    lines.push(
      fill(
        t(
          '{model} did not answer, so I read it myself.',
          'Hindi sumagot si {model}, kaya ako ang bumasa.',
          '{model} non ha risposto, quindi l’ho letto io.',
        ),
        NAMES[offer.provider],
      ),
    )
  if (plan.unclear)
    return [
      ...lines,
      ...leftOut(plan, said),
      ...(read?.unknown?.some(Boolean)
        ? []
        : [t('Allergic to which food?', 'Allergic sa anong pagkain?', 'Allergia a quale alimento?')]),
    ]
  if (!request.budget)
    return [
      ...lines,
      ...leftOut(plan, said),
      t('What is your budget?', 'Magkano ang badyet mo?', 'Qual è il tuo budget?'),
    ]
  if (said.typed && read && Object.keys(read).length === 0)
    lines.push(
      t(
        'I did not get that. Try “800 for 4, dinner”.',
        'Hindi ko nakuha iyon. Subukan ang “800 para sa 4, hapunan”.',
        'Non ho capito. Prova “800 per 4, cena”.',
      ),
    )
  return [
    ...lines,
    headline(plan, title),
    ...dayLines(plan, said, title),
    ...leftOut(plan, said),
    ...wishLines(plan),
    ...homeLines(plan, title),
  ]
}
