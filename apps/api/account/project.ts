import { z } from 'zod'

/**
 * Where signed-in people are kept: the address and the publishable key of the owner's Supabase
 * project. Both are public by design. There is NO secret key, here or anywhere: every request
 * carries the person's own token, and the database decides row by row.
 */
export type Project = {
  /** `https://<project>.supabase.co`, nothing after it. Every request goes there and nowhere else. */
  origin: string
  key: string
  /** The owner's address, trimmed and in small letters. Never leaves the server. */
  admin: string | null
}
type Env = Readonly<Record<string, string | undefined>>

/** A publishable key by its looks. A secret key, or the old all-powerful token, is refused. */
function publishable(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]{16,200}$/.test(key)) return true
  const [, claims, signature] = key.split('.')
  if (!claims || !signature || key.length > 600 || !/^[A-Za-z0-9._-]+$/.test(key)) return false
  try {
    const said = z.object({ role: z.string() }).parse(JSON.parse(Buffer.from(claims, 'base64url').toString()))
    return said.role === 'anon'
  } catch {
    return false
  }
}
function origin(address: string, local: boolean) {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return null
  }
  const plain = !url.username && !url.password && !url.search && !url.hash && url.pathname === '/'
  // A stand-in on this very machine, for the tests and for trying things out. Never a real project.
  if (local && plain && url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port)
    return url.origin
  return plain && url.protocol === 'https:' && !url.port && url.hostname.includes('.') ? url.origin : null
}
export const address = z.email().max(254)
/** Unset, empty or not an address: nobody is admin. */
export function adminOf(value: string | undefined) {
  const read = address.safeParse((value ?? '').trim().toLowerCase())
  return read.success ? read.data : null
}

/**
 * From the server's environment. All unset means that accounts are off, and so does anything
 * that cannot be read: Kucino then has guests only and behaves as it did before accounts.
 * `KUCINO_ACCOUNTS=off` switches them off without taking the other values away.
 */
export function readProject(env: Env, local = false): Project | null {
  const { KUCINO_SUPABASE_URL: url, KUCINO_SUPABASE_KEY: key } = env
  if (!url || !key || env.KUCINO_ACCOUNTS === 'off') return null
  const at = origin(url, local)
  if (!at || !publishable(key)) {
    // Says that something is wrong, and nothing of what it was.
    console.warn('Kucino accounts are off: the address or the key of the project cannot be used')
    return null
  }
  return { origin: at, key, admin: adminOf(env.KUCINO_ADMIN_EMAIL) }
}
