import { suits } from '../../../packages/domain/diet.ts'
import { answers, eats } from '../diet/choice.ts'
import { clearFirst, lovedFirst } from '../diet/kept.ts'
import { soonCaution } from '../diet/sign.ts'
import { shownDishes } from '../plans/state.ts'
import type { Soon } from './dishes.ts'

/** A page would rather open without these dishes than wait longer for them. */
const PATIENCE = 1500
let held: Promise<readonly Soon[]> | null = null
/**
 * The dishes of the menu, with a written recipe or still waiting for one. The list is fetched on its own once the app is open,
 * and pages work without it: with no connection there are simply no such dishes.
 */
export async function comingSoon(): Promise<readonly Soon[]> {
  const eat = eats()
  const fitting = shownDishes(await everyDish()).filter((dish) => suits(dish.suits, eat))
  const ordered = lovedFirst(fitting, answers()?.countries ?? [], ({ country }) => country)
  return clearFirst(ordered, (dish) => soonCaution(dish))
}
/** All of them, for the questions that ask how someone eats. */
export function everyDish(): Promise<readonly Soon[]> {
  held ??= import('./dishes.ts').then(
    ({ menu }) => menu,
    () => {
      held = null
      return []
    },
  )
  return Promise.race([
    held,
    new Promise<readonly Soon[]>((resolve) => {
      setTimeout(() => resolve([]), PATIENCE)
    }),
  ])
}
