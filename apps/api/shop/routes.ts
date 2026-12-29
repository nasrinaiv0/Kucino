import type { IncomingMessage } from 'node:http'
import { z } from 'zod'
import { accepting } from '../../../packages/contracts/shop.ts'
import type { Brake } from '../account/brake.ts'
import type { Minute } from '../minute.ts'
import { StoreError } from '../storage/errors.ts'
import { PlayApi } from './play.ts'
import { Rows } from './rows.ts'
import type { ShopSettings } from './settings.ts'
import { Shop } from './shop.ts'

/** The shop of the live server, or nothing while its settings are not there. */
export function openShop(settings: ShopSettings | null, changed?: (person: string) => void): Shop | null {
  if (!settings) return null
  const play = settings.google ? new PlayApi(settings.google) : null
  return new Shop(new Rows(settings), play, { app: settings.app, changed })
}

/** The two addresses the stores themselves call. No page has any business there. */
export const fromStore = (method: string | undefined, path: string) =>
  method === 'POST' && (path === '/v1/shop/apple' || path === '/v1/shop/google')

/** A notification from Apple is larger than anything a page sends. */
const LONGEST = 64_000
async function read<T extends z.ZodType>(
  req: IncomingMessage,
  schema: T,
  most: number,
): Promise<z.output<T>> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new StoreError(400, 'content_type')
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > most) throw new StoreError(413, 'too_large')
    chunks.push(chunk)
  }
  try {
    return schema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  } catch {
    throw new StoreError(400, 'invalid_request')
  }
}
const fromApple = z.strictObject({ signedPayload: z.string().min(100).max(LONGEST) })

/** How many posts of one caller in a minute may come to nothing before that caller is slowed. */
const IDLE = 30

/**
 * The two addresses the stores call. They need no sign-in and say only "noted": what they carry
 * is checked by signature, or asked again at Google.
 *
 * Nothing here is counted for everybody together, so no flood of junk stands in a store's way.
 * Only what came to nothing is counted, for the caller it came from. What Apple signed is always
 * read and, when its signature holds, always kept, whatever that caller sent before: checking one
 * is a body of 64 kB at most and three signatures, and reaches neither the table nor a store. A
 * post at Google's address is not signed, and looking its token up asks the table: a caller whose
 * posts came to nothing thirty times in a minute waits for the next one (Google sends a notice
 * again for days).
 */
export async function storeNotice(
  shop: Shop,
  req: IncomingMessage,
  path: string,
  caller: string,
  now: number,
  idle: Minute,
): Promise<unknown> {
  const name = `store ${caller}`
  const apple = path === '/v1/shop/apple'
  if (!apple && idle.so(name) >= IDLE) throw new StoreError(429, 'rate_limit')
  if (Number(req.headers['content-length'] ?? 0) > LONGEST + 100) throw new StoreError(413, 'too_large')
  try {
    const noted = apple
      ? await shop.apple((await read(req, fromApple, LONGEST + 100)).signedPayload, now)
      : await shop.google(await read(req, z.unknown(), 20_000), now)
    if (noted === 'ignored') idle.add(name)
    return { noted: true }
  } catch (error) {
    // The table or a store did not answer: that is no fault of whoever sent it.
    if (!(error instanceof StoreError) || error.status < 500) idle.add(name)
    throw error
  }
}

/**
 * `/v1/shop…` for the page. `person` is the id of whoever is signed in, as the accounts found it
 * from the session, or nothing: the page cannot name anybody. Accepting a purchase checks
 * signatures or asks Google, and writes: one person brings ten in ten minutes at most.
 */
export async function shopRoutes(
  shop: Shop | null,
  req: IncomingMessage,
  path: string,
  person: string | null,
  now: number,
  brake: Brake,
): Promise<unknown> {
  // Switched off: there is nothing to come back to, so it is not "try again later".
  if (!shop) throw new StoreError(404, 'shop_unavailable')
  const asked = `${req.method} ${path}`
  if (asked === 'POST /v1/shop/accept') {
    if (!person) throw new StoreError(401, 'sign_in')
    brake.take('accept', person, 10, 10 * 60_000)
    return shop.accept(person, await read(req, accepting, 20_000), now)
  }
  throw new StoreError(404, 'unavailable')
}
