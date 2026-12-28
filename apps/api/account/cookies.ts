import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Session } from './auth.ts'

/**
 * The two tokens of a signed-in person live in cookies that no script can read, are sent over
 * HTTPS only and only to Kucino itself. The page never sees them. `__Host-` makes the browser
 * itself refuse a cookie of that name from any other place or without `Secure`.
 */
const STAY = 60 * 86400
/** How the two tokens look. Anything else is neither kept in a cookie nor read from one. */
export const ACCESS = /^[A-Za-z0-9_-]{2,2000}\.[A-Za-z0-9_-]{2,3000}\.[A-Za-z0-9_-]{16,1024}$/
export const REFRESH = /^[A-Za-z0-9_-]{10,512}$/
const names = (secure: boolean) =>
  // A local server speaks plain http, where a browser accepts no `__Host-` cookie.
  secure ? { in: '__Host-kucino-in', stay: '__Host-kucino-stay' } : { in: 'kucino-in', stay: 'kucino-stay' }

/** Adds a cookie to an answer without taking away one that is already on it. */
export function addCookie(res: ServerResponse, cookie: string) {
  const before = res.getHeader('Set-Cookie')
  const kept = Array.isArray(before) ? before : typeof before === 'string' ? [before] : []
  res.setHeader('Set-Cookie', [...kept.filter((one) => one.split('=')[0] !== cookie.split('=')[0]), cookie])
}

export function readCookies(req: IncomingMessage, secure: boolean): Partial<Session> {
  const name = names(secure)
  const found = (wanted: string, looks: RegExp) => {
    const all = (req.headers.cookie ?? '').split('; ').filter((one) => one.startsWith(`${wanted}=`))
    const value = all[0]?.slice(wanted.length + 1) ?? ''
    // Two cookies of one name are somebody's trick. Neither is believed.
    return all.length === 1 && looks.test(value) ? value : undefined
  }
  // What cannot be a token is not there at all: the project is never asked about it.
  return { access: found(name.in, ACCESS), refresh: found(name.stay, REFRESH) }
}

export function writeCookies(res: ServerResponse, secure: boolean, session: Session | null, life = 3600) {
  const name = names(secure)
  const rest = `Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`
  addCookie(res, `${name.in}=${session?.access ?? ''}; ${rest}; Max-Age=${session ? life : 0}`)
  addCookie(res, `${name.stay}=${session?.refresh ?? ''}; ${rest}; Max-Age=${session ? STAY : 0}`)
}
