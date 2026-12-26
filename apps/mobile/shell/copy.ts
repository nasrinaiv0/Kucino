/**
 * The form of the second copy in the person's iCloud, and how two devices' copies are joined.
 * For each recipe and each choice the latest change wins. Nothing here touches the page.
 */
export type Save = { version: string; at: number; on: boolean }
/** Everything saved, or no longer saved. `since` is when the profile was last forgotten. */
export type Saves = { since: number; items: Record<string, Save> }
/** One choice. An empty value means that there is nothing to copy. */
export type Choice = { at: number; value: string | null }

/** Keeps the longest possible copy under the 64 KB that the app accepts. */
const MOST = 400
const DAY = 86_400_000
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
/** A clock far ahead would win for ever, so such a change is left out. */
const isTime = (value: unknown, now: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= now + DAY
function parse(raw: unknown): unknown {
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
export const noSaves = (since = 0): Saves => ({ since, items: {} })

/** Reads a copy that any version of the app may have written. What it cannot read is left out. */
export function readSaves(raw: unknown, now: number): Saves {
  const kept = parse(raw)
  if (!isRecord(kept) || !isRecord(kept.items)) return noSaves()
  const items: Saves['items'] = {}
  for (const [id, item] of Object.entries(kept.items)) {
    if (!/^[a-z0-9_-]{1,64}$/.test(id) || !isRecord(item)) continue
    const { version, at, on } = item
    if (typeof version !== 'string' || !/^[\w.+-]{1,32}$/.test(version)) continue
    if (typeof on === 'boolean' && isTime(at, now)) items[id] = { version, at, on }
  }
  return { since: isTime(kept.since, now) ? kept.since : 0, items }
}
export function joinSaves(ours: Saves, theirs: Saves): Saves {
  const since = Math.max(ours.since, theirs.since)
  const items = { ...theirs.items }
  for (const [id, save] of Object.entries(ours.items)) if (save.at > (items[id]?.at ?? -1)) items[id] = save
  return { since, items: Object.fromEntries(Object.entries(items).filter(([, { at }]) => at > since)) }
}
/** The same copy always becomes the same text, so two devices never answer each other for ever. */
export function writeSaves({ since, items }: Saves) {
  const newest = Object.entries(items)
    .sort(([a, x], [b, y]) => y.at - x.at || (a < b ? -1 : 1))
    .slice(0, MOST)
    .map(([id, { version, at, on }]) => [id, { version, at, on }])
  return JSON.stringify({ since, items: Object.fromEntries(newest) })
}
export function readChoice(raw: unknown, now: number): Choice | null {
  const kept = parse(raw)
  if (!isRecord(kept) || !isTime(kept.at, now)) return null
  return typeof kept.value === 'string' || kept.value === null ? { at: kept.at, value: kept.value } : null
}
export const writeChoice = ({ at, value }: Choice) => JSON.stringify({ at, value })
