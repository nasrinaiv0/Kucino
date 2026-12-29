import { readFile } from 'node:fs/promises'
import type { ServerResponse } from 'node:http'
import { StoreError } from '../storage/errors.ts'

/**
 * The console is a page of its own: built apart from the app (tools/build.ts puts it in
 * build/owner), never in the app's bundle, its offline cache or its links, and not for search
 * engines. Its rules are stricter than the app's: nothing from anywhere but Kucino itself, no
 * frames, no workers, no style or script written into the page.
 */
export const OWNER_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    // The picture for the authenticator app is drawn from text the server hands over.
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
}
const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
}
export function ownerHeaders(res: ServerResponse) {
  for (const [name, value] of Object.entries(OWNER_HEADERS)) res.setHeader(name, value)
}
/** `/owner/` and the few files beside it. Nothing below, nothing with a dot in front. */
export async function ownerPage(path: string, res: ServerResponse, pages: string) {
  if (path === '/owner') {
    res.writeHead(308, { Location: '/owner/' }).end()
    return
  }
  const file = path === '/owner/' ? 'index.html' : path.slice('/owner/'.length)
  const type = TYPES[file.split('.').at(-1) ?? '']
  if (!type || !/^[a-z0-9-]{1,40}\.(?:html|js|css)$/.test(file)) throw new StoreError(404, 'unavailable')
  const data = await readFile(`${pages}/${file}`).catch(() => null)
  if (!data) throw new StoreError(404, 'unavailable')
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length }).end(data)
}
