/** Keeps the screen on while a recipe is being cooked, when nobody has a clean hand to touch it. */
import { say } from './phone.ts'

let wanted = false
let asking = false
let lock: WakeLockSentinel | null = null

async function take() {
  if (!wanted || asking || lock || document.visibilityState !== 'visible' || !('wakeLock' in navigator))
    return
  asking = true
  try {
    const got = await navigator.wakeLock.request('screen')
    // The browser takes it back when the page is hidden. It is asked for again on return.
    got.addEventListener('release', () => {
      if (lock === got) lock = null
    })
    if (wanted) lock = got
    else await got.release()
  } catch {
    /* A phone low on power may say no. Cooking goes on. */
  } finally {
    asking = false
  }
}
export function awake(on: boolean) {
  if (on === wanted) return
  wanted = on
  // The phone apps do it themselves, because their web views may not offer it.
  say(on ? 'awake:on' : 'awake:off')
  if (on) void take()
  else void lock?.release().catch(() => {})
}
document.addEventListener('visibilitychange', () => void take())
