/**
 * The tables of signed-in people (supabase/migrations), tried on a Postgres made for this test and
 * thrown away after it. The real project is never touched: nothing here knows its address.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, chownSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'

const HOME = '/usr/lib/postgresql'
const read = (directory: string) => {
  try {
    return readdirSync(directory)
  } catch {
    return []
  }
}
const newest = read(HOME).sort((a, b) => Number(b) - Number(a))[0]
const options = newest
  ? {}
  : { skip: 'Postgres is not installed here, so the account tables were NOT tested' }
const tool = (name: string) => `${HOME}/${newest}/bin/${name}`
const migrations = 'supabase/migrations'

// Postgres refuses to run as root, which is who a container usually is.
const root = process.getuid?.() === 0
const id = (flag: '-u' | '-g') => Number(execFileSync('id', [flag, 'postgres'], { encoding: 'utf8' }))
const who = () => (root ? { uid: id('-u'), gid: id('-g') } : {})
let place = ''
const psql = (sql: string, ...more: string[]) =>
  execFileSync(
    tool('psql'),
    ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-h', place, '-U', 'postgres', ...more],
    { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
  )
before(() => {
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
})
after(() => {
  if (!place) return
  execFileSync(tool('pg_ctl'), ['-D', `${place}/data`, '-m', 'immediate', 'stop'], { ...who(), cwd: place })
  rmSync(place, { recursive: true, force: true })
})

test('a person reaches their own things, a guest reaches none, and nobody reaches another’s', options, () => {
  assert.match(psql(readFileSync('supabase/tests/accounts.sql', 'utf8')), /all kept/)
})
test('the tests leave nothing behind', options, () => {
  assert.equal(psql('select count(*) from auth.users').trim(), '0')
})
