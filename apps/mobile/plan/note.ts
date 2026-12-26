/** The line that says when there is no connection, and what that means for what is on screen. */
import type { Answer } from '../data.ts'
import { Refresh, WifiOff } from '../icons.ts'
import { button, el, fill, icon, t, writing } from '../ui.ts'

const clock = (at: number) =>
  new Intl.DateTimeFormat(writing, { hour: 'numeric', minute: '2-digit' }).format(at)

export function connection(again: () => void) {
  const root = el('p', 'plan-note')
  root.setAttribute('role', 'status')
  const retry = button(
    'plain',
    null,
    again,
    icon(Refresh, 16),
    el('span', '', t('Try again', 'Subukan muli', 'Riprova')),
  )
  return {
    root,
    /** `unread`: a typed line never reached the server, so nothing on screen answers it. */
    update({ old, failed, unread }: { old: Answer | null; failed: boolean; unread: boolean }) {
      root.hidden = !old && !failed
      if (old)
        root.replaceChildren(
          icon(WifiOff, 16),
          el(
            'span',
            '',
            fill(
              t('Offline. Plan from {time}.', 'Offline. Plano noong {time}.', 'Offline. Piano delle {time}.'),
              { time: clock(old.at) },
            ),
          ),
        )
      else if (failed)
        root.replaceChildren(
          icon(WifiOff, 16),
          el(
            'span',
            '',
            unread
              ? t(
                  'No connection. I have not read that yet.',
                  'Walang koneksyon. Hindi ko pa iyon nababasa.',
                  'Nessuna connessione. Non l’ho ancora letto.',
                )
              : t('No connection.', 'Walang koneksyon.', 'Nessuna connessione.'),
          ),
          retry,
        )
      else root.replaceChildren()
    },
  }
}
