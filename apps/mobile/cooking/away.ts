/** Timers that run on after the cook has left the recipe. They still ring, on any page. */
import type { Session } from '../../../packages/contracts/cooking.ts'
import type { Kitchen } from '../data.ts'
import { announce } from '../ui.ts'
import { remain } from '../voice/scene.ts'
import { ring } from './bell.ts'
import { timeUp } from './timer.ts'

const waiting = new Map<string, number[]>()

/** The recipe is open again, or finished, and minds its own timers. */
export function backAt(session: string) {
  for (const id of waiting.get(session) ?? []) clearTimeout(id)
  waiting.delete(session)
}
export function leftWith(kitchen: Kitchen, session: Session) {
  backAt(session.id)
  if (session.state === 'completed' || session.state === 'abandoned') return
  const running = session.timers.filter(({ state }) => state === 'running')
  waiting.set(
    session.id,
    running.flatMap((timer) => {
      const left = remain(timer, kitchen.now())
      if (!left) return []
      return window.setTimeout(() => {
        if (kitchen.denied) return
        announce(`${timer.label} · ${timeUp()}`)
        void ring()
      }, left)
    }),
  )
}
