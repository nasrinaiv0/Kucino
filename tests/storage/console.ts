/**
 * The owner console's server with everything real behind it that can be real here: the stand-in
 * signs people in (password, authenticator code), and every call to the database runs on a
 * throwaway Postgres with supabase/migrations on it, as the caller of the token.
 */
import assert from 'node:assert/strict'
import type { Me } from '../../packages/contracts/owner.ts'
import { type StandIn, standIn, totp } from '../integration/supabase.ts'
import { type Heard, kucino, projectOf, visitor } from '../integration/visitor.ts'
import { postgresRows } from './postgrest.ts'

type After = { after: (done: () => void) => void }
type Psql = (sql: string, ...more: string[]) => string
export const PASSWORD = 'a long sentence nobody guesses'

/** The stand-in's rows and people on a real Postgres. */
export const kept = (psql: Psql) => ({
  rows: postgresRows(psql),
  born: (id: string, email: string) =>
    void psql(`insert into auth.users (id, email) values ('${id}', '${email}')`),
  signed: (session: string, user: string) =>
    void psql(`insert into auth.sessions (id, user_id) values ('${session}', '${user}')`),
  left: (session: string) => void psql(`delete from auth.sessions where id = '${session}'`),
  factor: (id: string, user: string, status: 'unverified' | 'verified' | 'gone') =>
    void psql(
      status === 'gone'
        ? `delete from auth.mfa_factors where id = '${id}'`
        : `insert into auth.mfa_factors (id, user_id, status) values ('${id}', '${user}', '${status}')
           on conflict (id) do update set status = excluded.status`,
    ),
  shown: (session: string, factor: string) =>
    void psql(`update auth.sessions set factor_id = '${factor}' where id = '${session}'`),
})
/**
 * Each test leaves the database as it found it. Only a superuser can, and only by switching the
 * log's own guard off, as nobody on the project can.
 */
export const swept = (psql: Psql) =>
  psql(`set session_replication_role = replica; truncate private.owner_log;
    set session_replication_role = origin; delete from private.settings; delete from auth.users;
    update private.shop_door set proven_at = null`)
/**
 * A purchase from a live store, kept the only way there is: by the shop's own call, with the
 * shop's secret in the header, as the server sends it after the store's signature held.
 */
export function purchased(psql: Psql, person: string, store: 'apple' | 'google', until: string) {
  const writer = psql('set role owner_like; select private.shop_new_writer()').trim()
  const row = { store, original: `kept-${person}`, person, plan: 'yearly', revoked: false, sandbox: false }
  const sent = JSON.stringify({ ...row, until: Date.parse(until), seen: Date.now(), replaces: null })
  const outcome = psql(`begin;
select set_config('request.headers', '${JSON.stringify({ 'x-kucino-shop': writer })}', true) \\gset ignored_
set local role anon;
select public.shop_keep('${sent}');
commit;`).trim()
  assert.equal(outcome, 'kept')
}
export async function world(t: After, psql: Psql) {
  const supabase = await standIn(kept(psql))
  t.after(() => {
    supabase.close()
    swept(psql)
  })
  const url = await kucino(t, projectOf(supabase), undefined, 80)
  return { supabase, url }
}
const codes = new Map<string, string>()
/** The set-up code that the owner of the project was last given for this address. */
export const setupOf = (email: string) => codes.get(email) ?? ''
/** What the owner of the project runs in the SQL editor: makes the owner, or unseats one. A new set-up code. */
export function ownerNew(psql: Psql, email: string) {
  const made = psql(`select private.owner_new('${email}')`).trim()
  assert.match(made, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
  codes.set(email, made)
  return made
}
/** A person with a password who was made an owner, and holds a set-up code. Not seated yet. */
export function owner(supabase: StandIn, psql: Psql, email: string) {
  const id = supabase.make(email, PASSWORD)
  ownerNew(psql, email)
  return id
}
let callers = 10
/** The console in a browser. Each comes from an address of its own, so that no test brakes another. */
export function desk(url: string) {
  const browser = visitor(url, `127.0.9.${++callers}`)
  const it = {
    browser,
    ask: (
      path: string,
      method = 'GET',
      body?: unknown,
      headers: Record<string, string> = {},
    ): Promise<Heard> => browser.ask(`/owner/v1/${path}`, method, body, { 'x-kucino': 'owner', ...headers }),
    token: () => browser.jar.get('kucino-owner') ?? '',
    /** Address and password, the authenticator set up, and its code given: inside. */
    async enter(supabase: StandIn, email: string) {
      // The first time with the set-up code, as the page sends it; afterwards without.
      const seated = supabase.factors(email).some(({ status }) => status === 'verified')
      const setup = seated ? undefined : setupOf(email)
      const entered = await it.ask('enter', 'POST', { email, password: PASSWORD, setup })
      assert.equal(entered.status, 200, entered.text)
      assert.equal((entered.json as Me).setup, !seated)
      if ((entered.json as Me).step === 'enrol')
        assert.equal((await it.ask('factor', 'POST', { setup })).status, 200)
      const secret = supabase.factors(email).at(-1)?.secret ?? ''
      const inside = await it.ask('verify', 'POST', { code: totp(secret), setup })
      assert.equal(inside.status, 200, inside.text)
      assert.equal((inside.json as Me).step, 'in')
      return it
    },
  }
  return it
}
/** Every call that reads or changes something, with a body that would be taken from an owner. */
export const CALLS: [method: string, path: string, body?: unknown][] = [
  ['GET', 'people'],
  ['GET', 'people?starts=a'],
  ['GET', 'people/00000000-0000-4000-8000-000000000001'],
  ['PUT', 'people/00000000-0000-4000-8000-000000000001/plan', { until: null }],
  ['DELETE', 'people/00000000-0000-4000-8000-000000000001/plan'],
  ['POST', 'people/00000000-0000-4000-8000-000000000001/delete', { email: 'ana@example.test' }],
  ['GET', 'settings'],
  ['PUT', 'settings/limits', { value: { hearts: 5, days: 2 }, revision: 0 }],
  ['GET', 'log'],
  ['GET', 'dishes'],
]
export const code = (answer: Heard) =>
  `${answer.status} ${(answer.json as { code?: string } | null)?.code ?? ''}`
