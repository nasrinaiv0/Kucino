/**
 * The rows of the stand-in, kept in memory by the rules of supabase/migrations: a person reaches
 * only their own, a revision has to follow, a finished cooking is logged once, and a deleted
 * account leaves nothing. It answers the shapes of request that apps/api/account/rows.ts sends.
 */
export type Reply = { status: number; body: unknown }
export type Call = {
  method: string
  /** `hearts`, `rpc/finish_cooking`, … */
  name: string
  query: URLSearchParams
  body: Record<string, unknown>
  prefer: string
  me: string
  /** Whether the person of the token still has an account. */
  here: boolean
  gone: () => void
  /** What the token says of the second factor and of its sign-in, and whether there is no token at all. */
  aal?: string
  session?: string
  anon?: boolean
}
type Row = Record<string, unknown> & { user_id: string }
const refuse = (status: number, code: string, message = '') => ({ status, body: { code, message } })
const SHAPING = new Set(['select', 'order', 'on_conflict'])

export function memoryRows() {
  const tables: Record<string, Row[]> = {
    hearts: [],
    week_plans: [],
    cooking_sessions: [],
    cooking_history: [],
  }
  /** What the owner set, and the plans of people by id: for a test to fill. */
  const settings: unknown = {}
  const owner = {
    settings,
    plans: new Map<string, { source: string; until: string | null }>(),
    joined: new Map<string, string>(),
  }
  let tick = 0
  const matching = (rows: Row[], { query, me }: Call) =>
    rows.filter(
      (row) =>
        row.user_id === me &&
        [...query].every(([column, test]) => {
          if (SHAPING.has(column)) return true
          const among = /^in\.\((.*)\)$/.exec(test)?.[1]?.split(',')
          return among ? among.includes(String(row[column])) : test === `eq.${row[column]}`
        }),
    )
  const shown = (rows: Row[], query: URLSearchParams) => {
    const [by = '', way = ''] = (query.get('order') ?? '').split(',')[0]?.split('.') ?? []
    const sorted = by
      ? rows.toSorted((a, b) => (String(a[by]) < String(b[by]) ? -1 : 1) * (way === 'desc' ? -1 : 1))
      : rows
    const columns = (query.get('select') ?? '*').split(',')
    return sorted.map((row) =>
      columns[0] === '*' ? row : Object.fromEntries(columns.map((one) => [one, row[one]])),
    )
  }
  const stamp = () => new Date(Date.now() + ++tick).toISOString()
  const tooBig = (row: Record<string, unknown>) =>
    JSON.stringify(row.data ?? {}).length > 65536 || JSON.stringify(row.days ?? {}).length > 4096

  function finish({ body, me }: Call): Reply {
    const cooking = tables.cooking_sessions?.find((row) => row.user_id === me && row.id === body.session)
    if (!cooking) return refuse(404, 'PT404', 'no_such_cooking')
    const meals = tables.cooking_history ?? []
    if (cooking.state !== 'completed') {
      const { recipe_id, version } = cooking
      // Looked for before anything is written, as the database does.
      if (meals.some((row) => row.user_id === me && (row.id === body.meal || row.session_id === cooking.id)))
        return refuse(409, '23505', 'logged_before')
      meals.push({
        ...{ user_id: me, id: body.meal, session_id: cooking.id, recipe_id, version },
        ...{ dish: body.dish, portions: body.portions, completed_at: body.cooked_at },
      })
      Object.assign(cooking, {
        state: 'completed',
        revision: Number(cooking.revision) + 1,
        data: body.data,
        updated_at: stamp(),
      })
    }
    return { status: 200, body: meals.filter((row) => row.user_id === me && row.session_id === cooking.id) }
  }

  function ask(call: Call): Reply {
    const { method, name, query, body, me } = call
    if (name === 'rpc/kucino_settings') return { status: 200, body: owner.settings }
    if (name === 'rpc/my_plan') {
      if (!call.here) return { status: 200, body: [] }
      const plan = owner.plans.get(me)
      const runs = plan && (plan.until === null || Date.parse(plan.until) > Date.now())
      if (!owner.joined.has(me)) owner.joined.set(me, new Date().toISOString())
      const joined = owner.joined.get(me)
      return {
        status: 200,
        body: [
          {
            plan: runs ? 'premium' : 'free',
            source: runs ? plan.source : null,
            until: runs ? plan.until : null,
            joined,
          },
        ],
      }
    }
    if (name === 'rpc/finish_cooking') return call.here ? finish(call) : refuse(404, 'PT404')
    if (name === 'rpc/delete_my_account') {
      for (const [table, rows] of Object.entries(tables))
        tables[table] = rows.filter((row) => row.user_id !== me)
      call.gone()
      return { status: 204, body: null }
    }
    const rows = tables[name]
    if (!rows) return refuse(404, 'PGRST205')
    const mine = matching(rows, call)
    if (method === 'GET') return { status: 200, body: shown(mine, query) }
    if (method === 'DELETE') {
      // As on Supabase: no deleting without saying which rows.
      if (![...query.keys()].some((column) => !SHAPING.has(column))) return refuse(400, '21000')
      tables[name] = rows.filter((row) => !mine.includes(row))
      return { status: 204, body: null }
    }
    if (!call.here) return refuse(403, '42501')
    if (tooBig(body)) return refuse(400, '23514')
    const back = (written: Row[]) =>
      call.prefer.includes('return=representation')
        ? { status: method === 'POST' ? 201 : 200, body: shown(written, query) }
        : { status: method === 'POST' ? 201 : 204, body: null }
    if (method === 'POST') {
      const same = rows.find(
        (row) =>
          row.user_id === me &&
          (name === 'week_plans' ||
            row[name === 'hearts' ? 'recipe_id' : 'id'] === body[name === 'hearts' ? 'recipe_id' : 'id']),
      )
      if (same && !query.has('on_conflict')) return refuse(409, '23505')
      const under = rows.filter(
        (row) => row.user_id === me && ['in_progress', 'paused'].includes(String(row.state)),
      )
      if (name === 'cooking_sessions' && under.length >= 10) return refuse(422, 'PT422', 'too_many')
      const row = { ...(same ?? { user_id: me, revision: 1 }), ...body, updated_at: stamp() }
      if (same) Object.assign(same, row)
      else rows.push(row)
      return back([row])
    }
    if (method === 'PATCH') {
      for (const row of mine) {
        if (['completed', 'abandoned'].includes(String(row.state)))
          return refuse(409, 'PT409', 'terminal_conflict')
        if (body.revision !== Number(row.revision) + 1) return refuse(409, 'PT409', 'revision_conflict')
        if (body.state === 'completed') return refuse(409, 'PT409', 'finish_instead')
      }
      for (const row of mine) Object.assign(row, body, { updated_at: stamp() })
      return back(mine)
    }
    return refuse(405, 'PGRST117')
  }
  return { ask, tables, owner }
}
