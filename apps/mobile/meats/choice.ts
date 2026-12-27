import { offersMeat } from '../diet/choice.ts'
import { forget, preference, stored } from '../ui.ts'
import { isMeat, type Meat } from './family.ts'

const KEY = 'kucino-ui-meat'
/** The meat this person wants in dishes that offer one. Kept on this device only. */
export function chosenMeat(): Meat | null {
  const value = stored(KEY)
  return isMeat(value) && offersMeat(value) ? value : null
}
export const rememberMeat = (meat: Meat) => preference(KEY, meat)
export const forgetMeat = () => forget(KEY)
