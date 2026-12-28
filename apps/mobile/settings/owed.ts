/**
 * An erasing that Kucino's server has not heard of yet. "Erase my data" clears this device at
 * once, with or without a connection. Where the server could not be told, this note stays, and
 * the app tells the server the next time it reaches it, before it sends anything else
 * (data.ts). Only the note's form and what an answer means are here, so they are tested alone.
 */
export const OWED = 'kucino-erase'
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
/** The note as kept, or nothing where there is none, it is broken, or its time has passed. */
export function readOwed(raw: string | null, now: number): Owed | null {
  try {
    const kept: unknown = JSON.parse(raw ?? 'null')
    if (typeof kept !== 'object' || kept === null) return null
    const account: unknown = Reflect.get(kept, 'account')
    const at: unknown = Reflect.get(kept, 'at')
    if (typeof account !== 'string' || !NUMBER.test(account)) return null
    if (typeof at !== 'number' || !Number.isSafeInteger(at)) return null
    return now - at < LIFE && at <= now + LIFE ? { account, at } : null
  } catch {
    return null
  }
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
