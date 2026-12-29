import type { Sheet } from '../ui.ts'

/** The app starts again at `address`, as another person or as on a new device. */
export function startAgain(address = '#/') {
  const go = () => {
    history.replaceState(null, '', address)
    location.reload()
  }
  // An open sheet has a step of its own in the history, and that one is taken back first.
  if (history.state?.sheet) window.addEventListener('popstate', go, { once: true })
  else go()
}

/** Closes a sheet and goes on once its own step in the history is taken back. */
export function afterClose(panel: Sheet, fn: () => void) {
  if (history.state?.sheet) {
    window.addEventListener('popstate', fn, { once: true })
    panel.close()
  } else {
    panel.close()
    fn()
  }
}
