import { el } from '../ui.ts'

/** The last thing said on each side. Earlier messages are not kept anywhere. */
export function thread() {
  const root = el('section', 'plan-talk')
  root.setAttribute('aria-live', 'polite')
  return {
    root,
    say(you: string | null, lines: string[]) {
      const said = lines.map((line, index) => {
        const item = el('p', 'kucino-says', line)
        item.style.setProperty('--i', String(index))
        return item
      })
      root.replaceChildren(...(you ? [el('p', 'you-said', you)] : []), ...said)
    },
  }
}
