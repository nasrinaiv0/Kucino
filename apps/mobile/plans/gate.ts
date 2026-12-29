/** Which page is shown instead when the free days are over and there is no plan. */
import { theDoor } from '../account/door.ts'
import { standingNow, theSettings } from './state.ts'

export const PREMIUM = '#/premium'
/** What always opens: the plan itself, signing in, somebody's own data, the papers and help. */
const ALWAYS = new Set(['premium', 'account', 'settings', 'legal', 'help'])

/** `cooking`: the dish at this address is on the stove. Nobody is stopped halfway through it. */
export function gate(kind: string | undefined, cooking: boolean): 'on' | 'plan' | 'retry' {
  return cooking || ALWAYS.has(kind ?? '') ? 'on' : standingNow().go
}
/** Whether plans are spoken of at all: where one is needed, or where this person has one. */
export function plansShown() {
  return theDoor().accounts && (theSettings().plans.required || standingNow().premium)
}
