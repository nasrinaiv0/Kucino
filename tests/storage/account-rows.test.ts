/**
 * The journeys of a signed-in person (tests/integration/kitchen.ts) once more, with the REAL
 * tables answering: every request of apps/api/account/rows.ts runs on a throwaway Postgres with
 * supabase/migrations on it, as that person. What the stand-in's memory only imitates is tried here.
 */
import { kitchenJourneys } from '../integration/kitchen.ts'
import { standIn } from '../integration/supabase.ts'
import { cluster } from './cluster.ts'
import { postgresRows } from './postgrest.ts'

const { psql, options } = cluster()

kitchenJourneys(
  'on the real tables: ',
  () =>
    standIn({
      rows: postgresRows(psql),
      born: (id) => psql(`insert into auth.users (id) values ('${id}')`),
    }),
  options,
)
