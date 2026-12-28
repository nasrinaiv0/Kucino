/**
 * An erasing that Kucino's server has not heard of yet. "Erase my data" clears this device at
 * once, with or without a connection. Where the server could not be told, this note stays, and
 * the app tells the server the next time it reaches it, before it sends anything else
 * (data.ts). Only the note's form and what an answer means are here, so they are tested alone.
 */
export const OWED = 'kucino-erase'
/**
 * The number of a profile the app could not erase on the server after all, kept until the
 * person has been told once, with the address to write to.
 */
export const LOST = 'kucino-erase-lost'
/** How long the server's key for a profile lasts (apps/api/http.ts). Later no answer can come. */
const LIFE = 7 * 86_400_000
const NUMBER = /^[\w-]{1,64}$/

/** The profile number to erase, and when the person asked. */
export type Owed = { account: string; at: number }
/**
 * What the person is told. `both`: this device and the server. `device`: this device, and the
 * server as soon as it is reached. `unknown`: this device, and the server cannot be asked from here.
 */
export type Erased = 'both' | 'device' | 'unknown'

export const writeOwed = (account: string, at: number) => JSON.stringify({ account, at })
/** The note whatever its age, or nothing where there is none or it is broken. */
function written(raw: string | null): Owed | null {
  try {
    const kept: unknown = JSON.parse(raw ?? 'null')
    if (typeof kept !== 'object' || kept === null) return null
    const account: unknown = Reflect.get(kept, 'account')
    const at: unknown = Reflect.get(kept, 'at')
    if (typeof account !== 'string' || !NUMBER.test(account)) return null
    if (typeof at !== 'number' || !Number.isSafeInteger(at)) return null
    return { account, at }
  } catch {
    return null
  }
}
const alive = ({ at }: Owed, now: number) => now - at < LIFE && at <= now + LIFE
/** The note as kept, or nothing where there is none, it is broken, or its time has passed. */
export function readOwed(raw: string | null, now: number): Owed | null {
  const owed = written(raw)
  return owed && alive(owed, now) ? owed : null
}
/**
 * The number on a note whose time has passed. The server was never told and cannot be told
 * from here any more, so the person has to hear of it. Nothing for a note that still holds.
 */
export function lapsed(raw: string | null, now: number): string | null {
  const owed = written(raw)
  return owed && !alive(owed, now) ? owed.account : null
}
/**
 * What the server's answer means for the note. `told`: it has erased. `unknown`: the key of this
 * device no longer opens that profile, so nothing there can be reached from here and asking
 * again cannot help. `later`: it was not reached, or was too busy. `status` 0 is no answer.
 */
export function settled(status: number): 'told' | 'unknown' | 'later' {
  if (status >= 200 && status < 300) return 'told'
  return status === 401 || status === 403 ? 'unknown' : 'later'
}
