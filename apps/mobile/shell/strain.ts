/**
 * How the drawn glass (pane.ts) bears on this phone. It is judged after a second or so of movement,
 * and gives way in steps: first it is drawn at half the rate, then not at all.
 */
/** Moving frames that are enough to tell. */
const ENOUGH = 40
/** A frame longer than this is seen as a stutter: two in a row of a 60 Hz screen. In ms. */
const LATE = 34
const SHARE = 0.35
/** On average a frame may take this long here, in ms. */
const DEAREST = 4
/** iOS gives a page 30 frames in a second while it saves power. */
const SAVING = 28

export type Step = 0 | 1 | 2
export function strain() {
  let gaps: number[] = []
  let cost = 0
  let last = 0
  let step: Step = 0
  /** Null until it can tell. */
  return (now: number, moving: boolean, spent: number): Step | null => {
    if (moving && last) {
      gaps.push(now - last)
      cost += spent
    }
    last = moving ? now : 0
    if (gaps.length < ENOUGH) return null
    const late = gaps.filter((gap) => gap > LATE).length / gaps.length > SHARE
    if (late || cost / gaps.length > DEAREST) step = step ? 2 : 1
    gaps = []
    cost = 0
    return step
  }
}
/** Whether even the quickest frames of a page at rest come no faster than when power is saved. */
export function saving(gaps: readonly number[]) {
  const quick = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 4)]
  return quick !== undefined && quick > SAVING
}
/** Looks at a page at rest for a moment. */
export function savesPower() {
  return new Promise<boolean>((done) => {
    const gaps: number[] = []
    let last = 0
    const look = (now: number) => {
      if (last) gaps.push(now - last)
      last = now
      if (gaps.length < 10) requestAnimationFrame(look)
      else done(saving(gaps))
    }
    requestAnimationFrame(look)
  })
}
