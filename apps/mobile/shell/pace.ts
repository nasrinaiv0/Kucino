/**
 * Whether this phone keeps up. It is judged by what a person would notice: how evenly the page
 * moves under their finger. One that does not gets the light 3D model from the next start on
 * (viewer/tier.ts), and is judged afresh after a while.
 */
const KEY = 'kucino-ui-pace'
const DAYS = 14
const DAY = 86_400_000
/** A frame longer than this is seen as a stutter: two in a row of a 60 Hz screen. */
const LATE = 34
const ENOUGH = 150
const SHARE = 0.35
/** So long after the last step, the page has stopped. A finger that rests is not a late frame. */
const MOVING = 100

/** Null while too little has been seen to tell. */
export function keepsUp(gaps: readonly number[]): boolean | null {
  if (gaps.length < ENOUGH) return null
  return gaps.filter((gap) => gap > LATE).length / gaps.length <= SHARE
}
/** `raw` is when the phone was last found too slow. */
export function foundSlow(raw: string | null, now: number) {
  const at = Number(raw ?? Number.NaN)
  return Number.isFinite(at) && at <= now && now - at < DAYS * DAY
}
export function wasSlow() {
  try {
    return foundSlow(localStorage.getItem(KEY), Date.now())
  } catch {
    return false
  }
}
/** Keeps in mind that the phone fell behind. */
export function noteSlow() {
  try {
    localStorage.setItem(KEY, String(Date.now()))
  } catch {
    // Storage is closed to the page, so the next start is judged again.
  }
}
/** Looks on while the page scrolls, until it can tell. */
export function judgePace() {
  const gaps: number[] = []
  let last = 0
  let moved = 0
  let frame = 0
  const look = (now: number) => {
    frame = 0
    if (performance.now() - moved > MOVING) {
      last = 0
      return
    }
    if (last) gaps.push(now - last)
    last = now
    const good = keepsUp(gaps)
    if (good === null) {
      frame = requestAnimationFrame(look)
      return
    }
    document.removeEventListener('scroll', step, true)
    if (!good) noteSlow()
  }
  const step = () => {
    moved = performance.now()
    frame ||= requestAnimationFrame(look)
  }
  document.addEventListener('scroll', step, { capture: true, passive: true })
}
