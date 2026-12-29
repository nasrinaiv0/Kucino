import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Project } from '../account/project.ts'
import { reply } from '../http.ts'
import type { Named } from '../settings/dishes.ts'
import { StoreError } from '../storage/errors.ts'
import { Console } from './console.ts'
import { desk } from './desk.ts'
import { ownerHeaders, ownerPage } from './page.ts'
import { OwnerRows } from './rows.ts'

type Options = {
  secure: boolean
  dishes: readonly Named[]
  /** Called after a section was written, so that this server applies it at once. */
  changed: () => Promise<void>
  pages?: string
  pace?: number
  now?: () => number
}
const missing = () => new StoreError(404, 'unavailable')

/**
 * Everything under `/owner`: the page, and `/owner/v1/*` for it. Without a project there is no
 * console at all (the caller answers 404 before coming here).
 *
 * On top of the app's guards (Host, Origin, small bodies, http.ts): every call, reading ones too,
 * needs the header `x-kucino: owner`, which no other site can send without being let, and comes
 * from this very page as far as the browser says.
 */
export function ownerRoutes(project: Project, options: Options) {
  const console = new Console(project, options)
  const pages = options.pages ?? 'build/owner'
  return async (req: IncomingMessage, res: ServerResponse, url: URL, caller: string) => {
    ownerHeaders(res)
    const path = url.pathname
    if (!path.startsWith('/owner/v1/')) {
      if (req.method !== 'GET') throw missing()
      return ownerPage(path, res, pages)
    }
    const site = req.headers['sec-fetch-site']
    const from = req.headers.origin
    if (
      req.headers['x-kucino'] !== 'owner' ||
      (site !== undefined && site !== 'same-origin') ||
      (from !== undefined && from !== url.origin)
    )
      throw new StoreError(403, 'origin')
    console.slow(caller)
    const asked = `${req.method} ${path.slice('/owner/v1/'.length)}`
    if (asked === 'POST enter') return reply(res, await console.enter(req, res, caller))
    if (asked === 'POST leave') return reply(res, await console.leave(req, res))
    if (asked === 'GET me') return reply(res, await console.me(req, res))
    if (asked === 'POST factor') return reply(res, await console.enrol(req, res, caller))
    if (asked === 'POST verify') return reply(res, await console.verify(req, res, caller))
    const owner = await console.who(req, res)
    // Said here for a clear answer. The database says it again, and its word is what holds.
    if (owner.aal !== 'aal2') throw new StoreError(403, 'second_factor')
    const rows = new OwnerRows(project, owner.access)
    return reply(res, await desk(rows, req, url, options.dishes, options.changed))
  }
}
