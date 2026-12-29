/**
 * A Postgres made for one test file and thrown away after it, with the tables of signed-in people
 * (supabase/migrations) on it. The real project is never touched: nothing here knows its address.
 */
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, chownSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before } from 'node:test'

const HOME = '/usr/lib/postgresql'
const read = (directory: string) => {
  try {
    return readdirSync(directory)
  } catch {
    return []
  }
}
const newest = read(HOME).sort((a, b) => Number(b) - Number(a))[0]
const tool = (name: string) => `${HOME}/${newest}/bin/${name}`
const migrations = 'supabase/migrations'

// Postgres refuses to run as root, which is who a container usually is.
const root = process.getuid?.() === 0
const id = (flag: '-u' | '-g') => Number(execFileSync('id', [flag, 'postgres'], { encoding: 'utf8' }))
const who = () => (root ? { uid: id('-u'), gid: id('-g') } : {})

/** Whether there is a Postgres on this machine at all. */
export const installed = !!newest

/** One throwaway Postgres, for whoever begins and ends it: a test file (below), or a browser test. */
export function postgres() {
  let place = ''
  const psql = (sql: string, ...more: string[]) =>
    execFileSync(
      tool('psql'),
      ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-h', place, '-U', 'postgres', ...more],
      { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
    )
  /** The same without waiting, for two people at once. Answers with all that was said, errors too. */
  const start = (sql: string) =>
    new Promise<string>((resolve) => {
      const child = spawn(tool('psql'), ['-X', '-q', '-t', '-A', '-h', place, '-U', 'postgres'])
      let said = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (said += chunk))
      child.on('close', () => resolve(said))
      child.stdin.end(sql)
    })
  const begin = () => {
    if (!newest) return
    place = mkdtempSync(join(tmpdir(), 'kucino-pg-'))
    chmodSync(place, 0o700)
    const { uid, gid } = who()
    if (uid !== undefined && gid !== undefined) chownSync(place, uid, gid)
    const run = { ...who(), cwd: place, stdio: 'ignore' as const }
    execFileSync(tool('initdb'), ['-D', `${place}/data`, '-U', 'postgres', '-A', 'trust', '--no-sync'], run)
    const server = `-k ${place} -c listen_addresses='' -c fsync=off`
    execFileSync(tool('pg_ctl'), ['-D', `${place}/data`, '-o', server, '-w', 'start'], run)
    psql(readFileSync('supabase/tests/stand-in.sql', 'utf8'), '-v', 'db=postgres')
    // In order, as the role that owns the tables on Supabase, which is no superuser.
    for (const file of readdirSync(migrations).sort())
      psql(`set role owner_like;\n${readFileSync(join(migrations, file), 'utf8')}`)
  }
  const end = () => {
    if (!place) return
    execFileSync(tool('pg_ctl'), ['-D', `${place}/data`, '-m', 'immediate', 'stop'], { ...who(), cwd: place })
    rmSync(place, { recursive: true, force: true })
  }
  return { psql, start, begin, end }
}
/** Call once in a test file. `options` skips its tests, and says so, where Postgres is missing. */
export function cluster() {
  const { psql, start, begin, end } = postgres()
  before(begin)
  after(end)
  const options = newest
    ? {}
    : { skip: 'Postgres is not installed here, so the account tables were NOT tested' }
  return { psql, start, options }
}
