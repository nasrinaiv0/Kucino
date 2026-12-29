import { z } from 'zod'
import { PLANS } from '../../../packages/contracts/shop.ts'
import { StoreError } from '../storage/errors.ts'
import type { Ledger, Outcome, Purchase } from './ledger.ts'
import type { ShopSettings } from './settings.ts'

const away = () => new StoreError(503, 'shop_unavailable')
const LIMIT = 4000
const outcome = z.enum(['kept', 'same', 'stale', 'taken', 'nobody'])
const row = z.strictObject({
  store: z.enum(['apple', 'google']),
  original: z.string().min(1).max(2000),
  person: z.uuid(),
  plan: z.enum(PLANS),
  until: z.int().min(0),
  revoked: z.boolean(),
  sandbox: z.boolean(),
  seen: z.int().positive(),
})
type Fetch = (url: string, init: RequestInit) => Promise<Response>

/**
 * The live table of purchases, reached through four database functions and nothing else:
 * `shop_keep`, `shop_find`, `shop_tester`, `shop_proven`. Each one checks the header
 * `x-kucino-shop` against a hash kept in a private table before it does anything, so the secret
 * opens these four and no table, and the publishable key alone opens none of them.
 *
 * They are in supabase/migrations/20261229120000_shop.sql. `shop_keep` follows `settle` in
 * ledger.ts and sets the person's plan in the same transaction. Times cross as whole milliseconds.
 */
export class Rows implements Ledger {
  #settings: Pick<ShopSettings, 'origin' | 'key' | 'writer'>
  #fetch: Fetch

  constructor(settings: Pick<ShopSettings, 'origin' | 'key' | 'writer'>, fetcher: Fetch = fetch) {
    this.#settings = settings
    this.#fetch = fetcher
  }

  /** One call. It goes to the configured project only, follows no redirect and waits four seconds. */
  async #call(name: string, body: object): Promise<unknown> {
    try {
      const answer = await this.#fetch(`${this.#settings.origin}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: {
          apikey: this.#settings.key,
          'x-kucino-shop': this.#settings.writer,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(LIMIT),
      })
      if (!answer.ok) throw away()
      return await answer.json()
    } catch {
      throw away()
    }
  }

  async #read<T extends z.ZodType>(name: string, body: object, schema: T): Promise<z.output<T>> {
    const said = schema.safeParse(await this.#call(name, body))
    if (!said.success) throw away()
    return said.data
  }

  keep(next: Purchase): Promise<Outcome> {
    return this.#read('shop_keep', { purchase: { ...next, replaces: next.replaces ?? null } }, outcome)
  }
  find(store: Purchase['store'], original: string): Promise<Purchase | null> {
    return this.#read('shop_find', { store, original }, row.nullable())
  }
  tester(person: string): Promise<boolean> {
    return this.#read('shop_tester', { person }, z.boolean())
  }
  proven(): Promise<boolean> {
    return this.#read('shop_proven', {}, z.boolean())
  }
}
