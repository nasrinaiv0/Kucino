/**
 * Kucino with accounts, for the browser tests: a server of its own on this machine, before the
 * stand-in for Supabase that the integration tests use. No real project, no real address.
 */
import { once } from 'node:events'
import { app } from '../../apps/api/server.ts'
import { standIn } from '../integration/supabase.ts'
import { projectOf } from '../integration/visitor.ts'

export const ADMIN = 'owner@kucino.test'
export async function doorway() {
  const supabase = await standIn()
  const server = app({ db: ':memory:', accounts: projectOf(supabase, ADMIN), pace: 60 })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const at = server.address()
  if (!at || typeof at !== 'object') throw new Error('No address')
  return {
    supabase,
    url: `http://127.0.0.1:${at.port}`,
    close() {
      server.closeAllConnections()
      server.close()
      supabase.close()
    },
  }
}
