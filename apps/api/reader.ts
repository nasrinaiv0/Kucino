import { ALLERGENS } from '../../packages/contracts/nutrition.ts'
import type { Named, Plan, Provider, Understood } from '../../packages/contracts/plan.ts'
import { readRequest } from '../../packages/domain/ask.ts'
import type { Nameable } from '../../packages/domain/words.ts'
import { modelReader } from './model-reader.ts'

/** Turns a typed line, and the foods Kucino knows, into what the line asks for. */
export type Reader = {
  kind: Plan['reader']
  /** Only a model has one: the company a typed line is sent to. */
  provider?: Provider
  /** A model throws where it has no usable answer. The fixed rules always have one. */
  read: (text: string, pantry: Nameable[]) => Promise<Understood>
}
export const rules: Reader = { kind: 'rules', read: async (text, pantry) => readRequest(text, pantry) }

type Env = Readonly<Record<string, string | undefined>>
/**
 * The reader this server runs. A model only where the owner has set the switch, a key and the
 * model's name: which one to pay for is the owner's choice, so none is assumed. Anywhere else
 * none is built, and there is nothing a request could reach.
 */
export function readerFor(env: Env): Reader {
  const model = env.KUCINO_READER_MODEL
  if (env.KUCINO_READER !== 'model' || !env.ANTHROPIC_API_KEY || !model) return rules
  return modelReader({ model })
}

const both = (a: Named[] = [], b: Named[] = []) => [
  ...a,
  ...b.filter(({ word }) => !a.some((one) => one.word === word)),
]
/**
 * What the model read, laid over what the rules read. The model may add. It never takes a
 * caution away, and never changes a head count the rules read. A budget is the rules' alone.
 */
function joined(fixed: Understood, more: Understood): Understood {
  const out: Understood = { ...fixed }
  if (!fixed.more) {
    if (fixed.adults === undefined && more.adults !== undefined) out.adults = more.adults
    if (fixed.kids === undefined && more.kids !== undefined) out.kids = more.kids
  }
  const meal = more.meal ?? fixed.meal
  if (meal) out.meal = meal
  const origin = more.origin ?? fixed.origin
  if (origin) out.origin = origin
  for (const flag of ['day', 'week', 'allergy', 'uncertified', 'cheaper', 'stock'] as const)
    if (fixed[flag] || more[flag]) out[flag] = true
  // "Another person" is one more at the table, not another dish.
  if (fixed.next || (more.next && !fixed.more)) out.next = true
  const avoid = both(fixed.avoid, more.avoid)
  if (avoid.length) out.avoid = avoid
  const allergens = ALLERGENS.filter((id) => fixed.allergens?.includes(id) || more.allergens?.includes(id))
  if (allergens.length) out.allergens = allergens
  const like = both(fixed.like, more.like)
  if (like.length) out.like = like
  if (fixed.balance === undefined && more.balance !== undefined) out.balance = more.balance
  const missing = [...new Set([...(fixed.missing ?? []), ...(more.missing ?? [])])]
  if (missing.length) out.missing = missing
  const home = both(fixed.home, more.home)
  if (home.length) out.home = home
  // An allergy the rules could not place stays unplaced, whatever the model matched it to.
  const unknown = [...new Set([...(fixed.unknown ?? []), ...(more.unknown ?? [])])]
  if (unknown.length) out.unknown = unknown
  return out
}

export type Reading = { read: Understood; reader: Plan['reader']; failed: boolean }
/**
 * Reads a typed line. The fixed rules always do. A model reads it as well only where the
 * owner runs one and this person has said yes to that company; if it then gives no usable
 * answer, the rules' reading stands and `failed` says so.
 */
export async function reading(
  reader: Reader,
  text: string,
  pantry: Nameable[],
  allow: Provider | undefined,
): Promise<Reading> {
  const fixed = readRequest(text, pantry)
  if (reader.kind !== 'model' || !reader.provider || allow !== reader.provider)
    return { read: fixed, reader: 'rules', failed: false }
  try {
    return { read: joined(fixed, await reader.read(text, pantry)), reader: 'model', failed: false }
  } catch {
    return { read: fixed, reader: 'rules', failed: true }
  }
}
