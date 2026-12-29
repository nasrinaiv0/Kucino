import type { IncomingMessage } from 'node:http'
import { z } from 'zod'
import { accepting } from '../../../packages/contracts/shop.ts'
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

/**
 * `/v1/shop…`. `person` is the id of whoever is signed in, as the accounts found it from the
 * session, or nothing: the page cannot name anybody. The two addresses the stores call need no
 * sign-in and say only "noted": what they carry is checked by signature, or asked again at Google.
 */
export async function shopRoutes(
  shop: Shop | null,
  req: IncomingMessage,
  path: string,
  person: string | null,
  now: number,
): Promise<unknown> {
  // Switched off: there is nothing to come back to, so it is not "try again later".
  if (!shop) throw new StoreError(404, 'shop_unavailable')
  const asked = `${req.method} ${path}`
  if (asked === 'POST /v1/shop/accept') {
    if (!person) throw new StoreError(401, 'sign_in')
    return shop.accept(person, await read(req, accepting, 20_000), now)
  }
  if (asked === 'POST /v1/shop/apple') {
    await shop.apple((await read(req, fromApple, LONGEST + 100)).signedPayload, now)
    return { noted: true }
  }
  if (asked === 'POST /v1/shop/google') {
    await shop.google(await read(req, z.unknown(), 20_000), now)
    return { noted: true }
  }
  throw new StoreError(404, 'unavailable')
}
