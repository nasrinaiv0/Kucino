/**
 * The API on Vercel. The web host itself serves the pages, pictures and 3D models (tools/host.ts).
 *
 * It keeps what people save in memory, so a restart forgets it. That is enough to look around,
 * and not enough for real users: those need the database in docs/architecture.md.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { app } from '../server.ts'

const OWN = ['kucino.nasrinai.com']
// The addresses Vercel gives this very deployment, without the scheme.
const given = [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
]
const hosts = [...new Set([...OWN, ...given.flatMap((host) => (host ? [host] : []))])]
const server = app({ db: ':memory:', hosts })

export default function handler(req: IncomingMessage, res: ServerResponse) {
  server.emit('request', req, res)
}
