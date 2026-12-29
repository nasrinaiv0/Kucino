import type { IncomingMessage, ServerResponse } from 'node:http'
import { ACCESS, addCookie } from '../account/cookies.ts'

/**
 * The owner's sign-in is ONE cookie of its own, apart from the app's: no script reads it, it is
 * sent over HTTPS only, never from another site, and only to `/owner/v1`, so no request of the
 * app carries it. It holds the access token and nothing to renew it with: an hour at most, then
 * the owner signs in again.
 *
 * `__Host-` would force `Path=/` and so send it with every request of the app. `__Secure-` keeps
 * the browser's promise that it was set over HTTPS, and the narrow path.
 */
const PATH = '/owner/v1'
const name = (secure: boolean) => (secure ? '__Secure-kucino-owner' : 'kucino-owner')

export function readOwner(req: IncomingMessage, secure: boolean): string | null {
  const wanted = `${name(secure)}=`
  const all = (req.headers.cookie ?? '').split('; ').filter((one) => one.startsWith(wanted))
  const value = all[0]?.slice(wanted.length) ?? ''
  // Two of one name are somebody's trick, and what cannot be a token is not there at all.
  return all.length === 1 && ACCESS.test(value) ? value : null
}
/** `until` in milliseconds. Nothing: the cookie is taken away. */
export function writeOwner(res: ServerResponse, secure: boolean, access: string | null, life = 0) {
  const rest = `Path=${PATH}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`
  const seconds = access ? Math.max(1, Math.min(3600, Math.floor(life / 1000))) : 0
  addCookie(res, `${name(secure)}=${access ?? ''}; ${rest}; Max-Age=${seconds}`)
}
