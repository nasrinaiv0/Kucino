/** One thing that is on or off. The words are the control too, so the whole line can be pressed. */
import { type Child, el } from '../ui.ts'

export function toggle(on: boolean, change: (on: boolean) => void, ...label: Child[]) {
  const track = el('span', 'toggle-track', el('i'))
  const node = el('button', 'toggle', el('span', 'toggle-label', ...label), track)
  node.type = 'button'
  node.setAttribute('role', 'switch')
  node.setAttribute('aria-checked', String(on))
  node.addEventListener('click', () => {
    const next = node.getAttribute('aria-checked') !== 'true'
    node.setAttribute('aria-checked', String(next))
    change(next)
  })
  return node
}
