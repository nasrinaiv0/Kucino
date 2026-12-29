import type { IncomingMessage } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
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

/** How many posts of one caller in a minute may come to nothing: at Google's address, and at Apple's. */
const IDLE = 30
const FAILED = 120
/** How long a failed post beyond that waits for its answer, and how many wait at once on this server. */
const HOLD = 1000
const MOST_HELD = 100
let held = 0
/** Keeps whoever sends junk waiting. When too many wait already, nobody more does: they cost memory. */
async function hold() {
  if (held >= MOST_HELD) return
  held += 1
  await sleep(HOLD).finally(() => {
    held -= 1
  })
}

/**
 * The two addresses the stores call. They need no sign-in and say only "noted": what they carry
 * is checked by signature, or asked again at Google.
 *
 * Nothing here is counted for everybody together, so no flood of junk stands in a store's way.
 * Only what came to nothing is counted, for the caller it came from and for each address alone.
 *
 * What Apple signed is always read and, when its signature holds, always kept, at once, whatever
 * that caller sent before: only the signature tells it from junk, so nobody can be refused before
 * it was checked. A caller whose posts failed more often than Apple's ever would is told to slow
 * down, and waits for that answer; a true notice from the same address does not wait. What is left
 * is the check itself, for every post: a body of 64 kB at most and its signatures, and neither the
 * table nor a store is reached. Many connections at once can still make the server do that much.
 *
 * A post at Google's address is not signed, and looking its token up asks the table: a caller
 * whose posts came to nothing thirty times in a minute is refused before that (Google sends a
 * notice again for days).
 */
export async function storeNotice(
  shop: Shop,
  req: IncomingMessage,
  path: string,
  caller: string,
  now: number,
  idle: Minute,
): Promise<unknown> {
  const name = `${path} ${caller}`
  const apple = path === '/v1/shop/apple'
  if (!apple && idle.so(name) >= IDLE) throw new StoreError(429, 'rate_limit')
  try {
    if (Number(req.headers['content-length'] ?? 0) > LONGEST + 100) throw new StoreError(413, 'too_large')
    const noted = apple
      ? await shop.apple((await read(req, fromApple, LONGEST + 100)).signedPayload, now)
      : await shop.google(await read(req, z.unknown(), 20_000), now)
    // Signed by Apple and about nothing of ours is no junk. The same from Google may be anybody's.
    if (noted === 'ignored' && !apple) idle.add(name)
    return { noted: true }
  } catch (error) {
    // The table or a store did not answer: that is no fault of whoever sent it.
    if (error instanceof StoreError && error.status >= 500) throw error
    if (idle.add(name) <= FAILED || !apple) throw error
    await hold()
    throw new StoreError(429, 'rate_limit')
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
