import type { Sheet } from '../ui.ts'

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
