/**
 * Kucino with accounts, for the browser tests: a server of its own on this machine, before the
 * stand-in for Supabase that the integration tests use. No real project, no real address.
 */
import { once } from 'node:events'
import { app } from '../../apps/api/server.ts'
import { standIn } from '../integration/supabase.ts'
import { projectOf } from '../integration/visitor.ts'

/**
 * `set`: what the owner set in the project, read by the server as it starts. `keeper`: who keeps
 * the rows and hears of new people; in memory unless a test brings a real Postgres.
 */
export async function doorway(set: Record<string, unknown> = {}, keeper: Parameters<typeof standIn>[0] = {}) {
  const supabase = await standIn(keeper)
  supabase.memory.owner.settings = set
  let ahead = 0
  const clock = () => Date.now() + ahead
  const server = app({ db: ':memory:', accounts: projectOf(supabase), pace: 60, ownerPace: 60, clock })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const at = server.address()
  if (!at || typeof at !== 'object') throw new Error('No address')
  return {
    supabase,
    /** The same address may ask for a code once a minute. A test does not sit that minute out. */
    aMinuteLater() {
      ahead += 61_000
    },
    /** An owner's sign-in lasts an hour and no longer. */
    anHourLater() {
      ahead += 3_660_000
    },
    url: `http://127.0.0.1:${at.port}`,
    close() {
      server.closeAllConnections()
      server.close()
      supabase.close()
    },
  }
}
