import { z } from 'zod'
import { type Account, readAccount } from './play.ts'

/**
 * What the shop needs from the server's environment. The owner sets these at the web host and
 * nowhere else; none of them is ever sent to a page or printed.
 *
 * - `KUCINO_SUPABASE_URL`, `KUCINO_SUPABASE_KEY`: the project and its publishable key, the same
 *   two the accounts use. Both are public by design.
 * - `KUCINO_SHOP_WRITER`: the one secret. It opens the database functions that write a purchase
 *   (rows.ts) and nothing else in the project.
 * - `KUCINO_SHOP_APPLE_APP`: Apple's number of the app in App Store Connect ("Apple ID"). Not secret.
 * - `KUCINO_SHOP_GOOGLE_EMAIL`, `KUCINO_SHOP_GOOGLE_KEY`: the service account that may read
 *   purchases in Play Console, and its private key. Without them Android purchases are refused.
 * - `KUCINO_SHOP=off` switches the shop off without taking the other values away.
 */
export type ShopSettings = {
  origin: string
  key: string
  writer: string
  app: number | null
  google: Account | null
}
type Env = Readonly<Record<string, string | undefined>>

const secret = /^[A-Za-z0-9_-]{32,200}$/
const publishable = /^sb_publishable_[A-Za-z0-9_-]{16,200}$/
const number = z.string().regex(/^[1-9][0-9]{5,14}$/)

function origin(address: string) {
  try {
    const url = new URL(address)
    const plain = !url.username && !url.password && !url.search && !url.hash && url.pathname === '/'
    return plain && url.protocol === 'https:' && !url.port && url.hostname.includes('.') ? url.origin : null
  } catch {
    return null
  }
}

/**
 * All unset means that the shop is off: nobody can buy, and nothing about plans is answered.
 * So does anything that cannot be read. It says that something is wrong and nothing of what it was.
 */
export function readShop(env: Env): ShopSettings | null {
  const { KUCINO_SUPABASE_URL: url, KUCINO_SUPABASE_KEY: key, KUCINO_SHOP_WRITER: writer } = env
  if (!writer || env.KUCINO_SHOP === 'off') return null
  const at = url ? origin(url) : null
  const app = env.KUCINO_SHOP_APPLE_APP
  if (
    !at ||
    !key ||
    !publishable.test(key) ||
    !secret.test(writer) ||
    (app && !number.safeParse(app).success)
  ) {
    console.warn('Kucino shop is off: a setting of the shop cannot be used')
    return null
  }
  const google = readAccount(env.KUCINO_SHOP_GOOGLE_EMAIL, env.KUCINO_SHOP_GOOGLE_KEY)
  if (!google && (env.KUCINO_SHOP_GOOGLE_EMAIL || env.KUCINO_SHOP_GOOGLE_KEY))
    console.warn('Kucino shop takes no Android purchase: the service account cannot be used')
  return { origin: at, key, writer, app: app ? Number(app) : null, google }
}
