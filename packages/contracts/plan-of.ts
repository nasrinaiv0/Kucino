/** Where a plan comes from: given by the owner, or bought in one of the two stores. Nothing else. */
export const SOURCES = ['gift', 'apple', 'google'] as const
export type Source = (typeof SOURCES)[number]

/** The plan of a signed-in person as the project last said it. `until` in milliseconds; `null`: no end. */
export type PlanOf =
  { kind: 'free'; source: null; until: null } | { kind: 'premium'; source: Source; until: number | null }
export const FREE: PlanOf = { kind: 'free', source: null, until: null }

/** What the project said of a signed-in person, and when it said so (the server's clock). */
export type Known = { plan: PlanOf; joined: number; at: number }

/** What `POST /v1/demo` tells the page about plans. Nothing in it is a price. */
export type PlansTold = {
  required: boolean
  freeDays: number
  /** Of the signed-in person, as the project answered on this very request. `null`: nobody is signed in, or no answer. */
  known: Known | null
}
