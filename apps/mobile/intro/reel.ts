/**
 * The moving parts of the welcome. Only place, opacity and the cut of a picture ever
 * change, and nothing repeats. It uses the browser's own animations and keeps hold of each one,
 * because a pause has to stop the pictures part-way and let them go on from there. Words already
 * on their way in are let through, so what is on the screen during a pause can be read.
 */
import { motion } from '../ui.ts'

type Ends = readonly [string, string]
export type Change = {
  opacity?: readonly [number, number]
  transform?: Ends
  /** Like a transform, a cut that opens or closes is movement. */
  clipPath?: Ends
}
type How = {
  wait?: number
  ease?: string
  /** Goes on through a pause: a word stopped half-way in is too faint to read. */
  through?: boolean
}
/** Arrives quickly and takes its time to come to rest. */
export const SETTLE = 'cubic-bezier(0.16, 1, 0.3, 1)'
/** How much longer than its time a fade may take before it counts as over. */
const GRACE = 150
/** For slow moves that should never seem to start or stop. */
export const DRIFT = 'cubic-bezier(0.3, 0.2, 0.4, 1)'

/**
 * A whole surface coming or going: the door, the film, the welcome itself. It is not part
 * of the film, so a pause never holds it half-way. Settles when it is over, however it ends.
 *
 * It also settles by the clock. A browser draws nothing while the first page of the app is
 * being made ready behind the welcome, its animations stand still then, and a Skip would
 * seem not to have been heard.
 */
export function fade(node: HTMLElement, from: number, to: number, ms: number) {
  const run = node.animate([{ opacity: from }, { opacity: to }], {
    duration: ms,
    easing: 'ease-in-out',
    fill: 'both',
  })
  const over = run.finished.then(
    () => {},
    () => {},
  )
  return Promise.race([over, new Promise<void>((resolve) => setTimeout(resolve, ms + GRACE))])
}
export function reel() {
  const running = new Set<Animation>()
  let stilled: Animation[] = []
  let held = false
  return {
    /** Whether things may travel. With reduced motion they only fade. */
    get moves() {
      return motion()
    },
    /**
     * Changes one thing over time. While it waits to begin it already shows its start, and
     * it stays as it ends. With reduced motion nothing travels: the thing is put where it
     * would have ended, and only a fade is played.
     */
    play(
      node: HTMLElement,
      change: Change,
      ms: number,
      { wait = 0, ease = SETTLE, through = false }: How = {},
    ) {
      const { opacity, transform, clipPath } = change
      const travels = motion() && Boolean(transform ?? clipPath)
      if (transform && !travels) node.style.transform = transform[1]
      if (!travels && !opacity) return null
      const frame = (end: 0 | 1): Keyframe => ({
        ...(opacity && { opacity: opacity[end] }),
        ...(travels && transform && { transform: transform[end] }),
        ...(travels && clipPath && { clipPath: clipPath[end] }),
      })
      const run = node.animate([frame(0), frame(1)], {
        duration: ms,
        delay: wait,
        easing: ease,
        fill: 'both',
      })
      if (through) return run
      running.add(run)
      // Kept only while it runs. A change that was cut short has nothing more to say.
      run.finished.then(
        () => running.delete(run),
        () => running.delete(run),
      )
      if (held) {
        run.pause()
        stilled.push(run)
      }
      return run
    },
    hold() {
      if (held) return
      held = true
      stilled = [...running].filter((run) => run.playState === 'running')
      for (const run of stilled) run.pause()
    },
    roll() {
      held = false
      for (const run of stilled) run.play()
      stilled = []
    },
  }
}
export type Reel = ReturnType<typeof reel>
