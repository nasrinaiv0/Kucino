/**
 * The API on Vercel. The web host itself serves the pages, pictures and 3D models (tools/host.ts).
 *
 * It keeps what people save in memory, so a restart forgets it. That is enough to look around,
 * and not enough for real users: those need the database in docs/architecture.md.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readProject } from '../account/project.ts'
import { app } from '../server.ts'
import { readShop } from '../shop/settings.ts'

const OWN = ['kucino.nasrinai.com']
// The addresses Vercel gives this very deployment, without the scheme.
const given = [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
]
const hosts = [...new Set([...OWN, ...given.flatMap((host) => (host ? [host] : []))])]
// Accounts are on only when the owner has named the project in Vercel's settings. Until then
// everybody is a guest, exactly as before.
// In-app purchases are on only when their own secret is set as well (shop/settings.ts).
const server = app({ db: ':memory:', hosts, accounts: readProject(process.env), shop: readShop(process.env) })

export default function handler(req: IncomingMessage, res: ServerResponse) {
  server.emit('request', req, res)
}
