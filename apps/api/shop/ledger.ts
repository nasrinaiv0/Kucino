import type { Plan } from '../../../packages/contracts/shop.ts'

/**
 * One purchase as the server knows it. `original` is the store's own name for the first
 * purchase (Apple's original transaction, Google's purchase token): every renewal carries it.
 */
export type Purchase = {
  store: 'apple' | 'google'
  original: string
  person: string
  plan: Plan
  /** Paid until then, in milliseconds. */
  until: number
  /** Refunded, taken back, on hold or paused: it opens nothing, whatever `until` says. */
  revoked: boolean
  /** Bought in the store's test surroundings. */
  sandbox: boolean
  /** When the store said so. An older word about the same purchase changes nothing. */
  seen: number
  /** Google only: the purchase this one took the place of. */
  replaces?: string
}

/**
 * kept: written. same: said before, nothing changed. stale: older than what is known.
 * taken: this purchase belongs to somebody else, and stays theirs.
 * nobody: the account it names is not there (any more). Only the live table says so.
 */
export type Outcome = 'kept' | 'same' | 'stale' | 'taken' | 'nobody'

/**
 * The rule of the table, in one place. One purchase serves one person for ever; the newest word
 * of the store wins; the same word twice is no change. The database function of the live
 * table (supabase/migrations, shop_keep) decides exactly so (tests/unit/shop-ledger.test.ts says how).
 */
export function settle(known: Purchase | undefined, next: Purchase): { row: Purchase; outcome: Outcome } {
  if (!known) return { row: next, outcome: 'kept' }
  if (known.person !== next.person) return { row: known, outcome: 'taken' }
  if (next.seen < known.seen) return { row: known, outcome: 'stale' }
  // A purchase once seen in the live store is never turned into a test purchase, or back.
  if (next.sandbox !== known.sandbox) return { row: known, outcome: 'stale' }
  // Two words of the same moment: the one that takes the purchase back holds.
  if (next.seen === known.seen && known.revoked && !next.revoked) return { row: known, outcome: 'stale' }
  const same = next.until === known.until && next.revoked === known.revoked && next.plan === known.plan
  return same ? { row: { ...known, seen: next.seen }, outcome: 'same' } : { row: next, outcome: 'kept' }
}

/** Whether this row opens Kucino now. A test purchase does so only for a tester. */
export function opens(row: Purchase, now: number, tester: boolean) {
  return !row.revoked && row.until > now && (!row.sandbox || tester)
}

/** Where purchases are kept. The page can never reach it: see rows.ts. */
export type Ledger = {
  keep(next: Purchase): Promise<Outcome>
  find(store: Purchase['store'], original: string): Promise<Purchase | null>
  /** Whether this person is on the table of testers. */
  tester(person: string): Promise<boolean>
  /** Whether a purchase from a live store was ever accepted. The console asks before `plans.required`. */
  proven(): Promise<boolean>
}

/** In memory, for the tests and for trying things out. It forgets at a restart, so it is never the live one. */
export class MemoryLedger implements Ledger {
  #rows = new Map<string, Purchase>()
  #testers: Set<string>
  constructor(testers: readonly string[] = []) {
    this.#testers = new Set(testers)
  }
  async keep(next: Purchase): Promise<Outcome> {
    const key = `${next.store} ${next.original}`
    const { row, outcome } = settle(this.#rows.get(key), next)
    if (outcome === 'taken') return outcome
    this.#rows.set(key, row)
    const old = next.replaces ? this.#rows.get(`${next.store} ${next.replaces}`) : undefined
    // The purchase it took the place of opens nothing any more, and only its own person's.
    if (outcome === 'kept' && old && old.person === next.person)
      this.#rows.set(`${old.store} ${old.original}`, { ...old, revoked: true, seen: next.seen })
    return outcome
  }
  async find(store: Purchase['store'], original: string) {
    return this.#rows.get(`${store} ${original}`) ?? null
  }
  async tester(person: string) {
    return this.#testers.has(person)
  }
  async proven() {
    return [...this.#rows.values()].some((row) => !row.sandbox)
  }
}
