/**
 * Just enough of Supabase's Data API for the requests that apps/api/account/rows.ts sends: each
 * becomes one statement, run as the signed-in person on the test's own Postgres, so the real
 * tables, rights, policies and triggers answer. For tests only.
 */
import type { Call, Reply } from '../integration/supabase-rows.ts'

const name = /^[a-z_]+$/
const SHAPING = new Set(['select', 'order', 'on_conflict'])
const said = (value: unknown) =>
  value === null || value === undefined
    ? 'null'
    : typeof value === 'object'
      ? `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`
      : `'${String(value).replaceAll("'", "''")}'`
const names = (list: string) => {
  const all = list.split(',')
  if (!all.every((one) => name.test(one))) throw new Error(`not a plain list of columns: ${list}`)
  return all.join(', ')
}
const ONE = ['kucino_settings', 'owner_known', 'owner_begin', 'owner_seat', 'owner_write_settings']
// What the Data API answers for the refusals of the database.
const STATUS: Record<string, number> = { '23505': 409, '42501': 403, '23514': 400 }

function statement({ method, name: target, query, body, prefer }: Call) {
  const rpc = /^rpc\/([a-z_]+)$/.exec(target)?.[1]
  if (rpc === 'delete_my_account') return 'select public.delete_my_account()'
  const given = Object.entries(body)
  if (rpc) {
    const sent = given.map(([key, value]) => `${names(key)} => ${said(value)}`)
    // A function that answers one value, or none, is answered as that value and not as rows.
    if (ONE.includes(rpc)) return `select to_json(public.${rpc}(${sent.join(', ')}))`
    if (rpc === 'owner_delete_person') return `select public.${rpc}(${sent.join(', ')})`
    return `select coalesce(json_agg(t), '[]') from public.${rpc}(${sent.join(', ')}) t`
  }
  const table = `public.${names(target)}`
  const filters = [...query]
    .filter(([column]) => !SHAPING.has(column))
    .map(([column, test]) => {
      const among = /^in\.\((.*)\)$/.exec(test)?.[1]
      if (among !== undefined) return `${names(column)} in (${among.split(',').map(said).join(', ')})`
      if (!test.startsWith('eq.')) throw new Error(`a filter this stand-in does not know: ${test}`)
      return `${names(column)} = ${said(test.slice(3))}`
    })
  const where = filters.length ? ` where ${filters.join(' and ')}` : ''
  const columns = names(query.get('select') ?? 'user_id')
  const order = (query.get('order') ?? '')
    .split(',')
    .filter(Boolean)
    .map((one) => `${names(one.split('.')[0] ?? '')} ${one.endsWith('.desc') ? 'desc' : 'asc'}`)
  if (method === 'GET') {
    const sorted = order.length ? ` order by ${order.join(', ')}` : ''
    return `select coalesce(json_agg(t), '[]') from (select ${columns} from ${table}${where}${sorted}) t`
  }
  const kept = prefer.includes('return=representation')
  const back = (write: string) =>
    kept ? `with w as (${write} returning ${columns}) select coalesce(json_agg(w), '[]') from w` : write
  if (method === 'DELETE') return `delete from ${table}${where}`
  const keys = given.map(([key]) => names(key))
  if (method === 'PATCH')
    return back(
      `update ${table} set ${given.map(([key, value]) => `${names(key)} = ${said(value)}`).join(', ')}${where}`,
    )
  const again = query.get('on_conflict')
  const merge = again
    ? ` on conflict (${names(again)}) do update set ${keys.map((key) => `${key} = excluded.${key}`).join(', ')}`
    : ''
  return back(
    `insert into ${table} (${keys.join(', ')}) values (${given.map(([, value]) => said(value)).join(', ')})${merge}`,
  )
}

export function postgresRows(psql: (sql: string, ...more: string[]) => string) {
  return (call: Call): Reply => {
    const { aal, session: session_id } = call
    const person = { sub: call.me, role: 'authenticated', is_anonymous: false, aal, session_id }
    const claims = call.anon ? '' : JSON.stringify(person)
    const sql = `\\set VERBOSITY verbose
begin;
select set_config('request.jwt.claims', '${claims}', true) \\gset ignored_
set local role ${call.anon ? 'anon' : 'authenticated'};
${statement(call)};
commit;`
    try {
      const answer = psql(sql).trim()
      if (call.name === 'rpc/delete_my_account') call.gone()
      const rows: unknown = answer ? JSON.parse(answer) : null
      return {
        status: answer ? (call.method === 'POST' && !call.name.startsWith('rpc/') ? 201 : 200) : 204,
        body: rows,
      }
    } catch (error) {
      const [, code = '', message = ''] = /ERROR:\s+(\w{5}): (.*)/.exec(String(error)) ?? []
      const status = /^PT\d{3}$/.test(code) ? Number(code.slice(2)) : (STATUS[code] ?? 400)
      return { status, body: { code, message } }
    }
  }
}
