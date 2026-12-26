import type { SQLTagStore } from 'node:sqlite'
import type { Popular } from '../../../packages/contracts/cooking.ts'

/** Fewer people than this are not a crowd: their number stays here, so it points at nobody. */
export const ENOUGH = 3

/**
 * How many people love each dish, finished cooking it, and did both. `kin` names the dish each
 * recipe is a version of, so somebody who loves two versions of it is still one person.
 */
export function popular(sql: SQLTagStore, kin: Record<string, string>): Popular[] {
  const crowd = (count: unknown) => (Number(count) >= ENOUGH ? Number(count) : 0)
  return sql.all`WITH kin AS (SELECT key AS recipe_id, value AS dish FROM json_each(${JSON.stringify(kin)})),
   loved AS (SELECT DISTINCT dish,owner FROM bookmarks JOIN kin USING (recipe_id)),
   cooked AS (SELECT DISTINCT dish,h.owner FROM cooking_history h
     JOIN cooking_sessions s ON s.owner=h.owner AND s.id=h.session_id JOIN kin USING (recipe_id)),
   people AS (SELECT dish,owner,1 AS loves,0 AS cooks FROM loved
     UNION ALL SELECT dish,owner,0,1 FROM cooked),
   each AS (SELECT dish,owner,max(loves) AS loves,max(cooks) AS cooks FROM people GROUP BY dish,owner)
   SELECT dish,sum(loves) AS loved,sum(cooks) AS cooked,sum(loves*cooks) AS both FROM each
   GROUP BY dish ORDER BY dish`
    .map((row) => ({
      dish: String(row.dish),
      loved: crowd(row.loved),
      cooked: crowd(row.cooked),
      both: crowd(row.both),
    }))
    .filter(({ loved, cooked }) => loved || cooked)
}
