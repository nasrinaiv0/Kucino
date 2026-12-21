export type Profile = { account: string; serverNow: number; until: number }
export type Grant = Profile & { wall: number }
const day = 86_400_000

export function authorize(profile: Profile, wall = Date.now()): Grant | null {
  const { account, serverNow, until } = profile
  if (
    typeof account !== 'string' ||
    !account.trim() ||
    account.length > 128 ||
    !Number.isSafeInteger(serverNow) ||
    serverNow <= 0 ||
    !Number.isSafeInteger(until) ||
    until <= serverNow
  )
    return null
  return { account, serverNow, wall, until: Math.min(until, serverNow + day) }
}

export function restoreTime(grant: Grant, wall = Date.now()) {
  if (!Number.isSafeInteger(grant.wall) || wall < grant.wall) return null
  const now = grant.serverNow + wall - grant.wall
  return Number.isSafeInteger(now) && now < grant.until && grant.until - grant.serverNow <= day ? now : null
}

// performance.now can stop during system sleep. Use elapsed wall time too,
// but flag divergence and never let a backward correction extend a timer.
export class RecoveryClock {
  #wall: () => number
  #mono: () => number
  #last: number
  #start: number
  uncertain = false
  constructor(start: number, wall = Date.now, mono = () => performance.now()) {
    const epoch = wall()
    const tick = mono()
    this.#start = this.#last = start
    this.#wall = () => wall() - epoch
    this.#mono = () => Math.floor(mono() - tick)
  }
  time() {
    const monotonic = this.#mono()
    const wall = this.#wall()
    if (Math.abs(monotonic - wall) > 2000) this.uncertain = true
    this.#last = Math.max(this.#last, this.#start + monotonic, this.#start + wall)
    return this.#last
  }
}
