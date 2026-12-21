import { randomUUID } from 'node:crypto'
import type { SQLTagStore } from 'node:sqlite'
import { rational } from '../../../packages/calculation/scale.ts'
import type { Session } from '../../../packages/contracts/cooking.ts'
import { StoreError } from './errors.ts'

// Each exact, confirmed recipe line maps to one debit. The trigger atomically
// updates its matching stock row. The enclosing transaction owns all lines.
export function consume(sql: SQLTagStore, owner: string, session: Session): string[] {
  const conflict = new StoreError(409, 'pantry_conflict')
  return session.snapshot.lines.map(({ id, ingredientId, scaled, optional }) => {
    if (optional || !scaled?.unit || scaled.max !== undefined) throw conflict
    const item = sql.get`SELECT quantity,per_unit FROM pantry_items
    WHERE owner=${owner} AND ingredient_id=${ingredientId} AND unit=${scaled.unit}`
    if (!item || typeof item.per_unit !== 'number' || typeof item.quantity !== 'number') throw conflict
    const [numerator, denominator] = rational(scaled.min)
    const increments = numerator * BigInt(item.per_unit)
    if (increments % denominator !== 0n) throw conflict
    const debit = increments / denominator
    if (debit <= 0n || debit > BigInt(item.quantity)) throw conflict
    const movementId = randomUUID()
    sql.run`INSERT INTO inventory_movements(owner,id,session_id,line_id,ingredient_id,unit,delta,per_unit)
    VALUES(${owner},${movementId},${session.id},${id},${ingredientId},${scaled.unit},${-debit},${item.per_unit})`
    return movementId
  })
}
