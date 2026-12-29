/** Where a plan comes from: given by the owner, or bought in one of the two stores. Nothing else. */
export const SOURCES = ['gift', 'apple', 'google'] as const
export type Source = (typeof SOURCES)[number]

/** The plan of a signed-in person as the project last said it. `until` in milliseconds; `null`: no end. */
export type PlanOf =
  { kind: 'free'; source: null; until: null } | { kind: 'premium'; source: Source; until: number | null }
export const FREE: PlanOf = { kind: 'free', source: null, until: null }

/** What the project said of a signed-in person, and when it said so (the server's clock). */
export type Known = { plan: PlanOf; joined: number; at: number }

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)
/** The project's last answer about this person, out of whatever was kept or sent. Anything odd is no answer. */
export function readKnown(kept: unknown): Known | null {
  if (typeof kept !== 'object' || kept === null) return null
  const [joined, at] = [number(Reflect.get(kept, 'joined')), number(Reflect.get(kept, 'at'))]
  const plan: unknown = Reflect.get(kept, 'plan')
  if (joined === null || at === null || typeof plan !== 'object' || plan === null) return null
  const source = SOURCES.find((one) => one === Reflect.get(plan, 'source'))
  const until: unknown = Reflect.get(plan, 'until')
  if (Reflect.get(plan, 'kind') !== 'premium' || !source) return { plan: FREE, joined, at }
  if (until !== null && number(until) === null) return null
  return { plan: { kind: 'premium', source, until: number(until) }, joined, at }
}

/** What `POST /v1/demo` tells the page about plans. Nothing in it is a price. */
export type PlansTold = {
  required: boolean
  freeDays: number
  /** Of the signed-in person, as the project answered on this very request. `null`: nobody is signed in, or no answer. */
  known: Known | null
}
