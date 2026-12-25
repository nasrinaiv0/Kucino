import { button, el, t } from '../ui.ts'

/** Something to tap under Kucino's reply, in place of typing it. */
export type Choice = { label: string; take: () => void }

/** The last thing said on each side. Earlier messages are not kept anywhere. */
export function thread() {
  const root = el('section', 'plan-talk')
  root.setAttribute('aria-live', 'polite')
  return {
    root,
    say(you: string | null, lines: string[], choices: Choice[] = []) {
      const said = lines.map((line, index) => {
        const item = el('p', 'kucino-says', line)
        item.style.setProperty('--i', String(index))
        return item
      })
      // Words only: the choices read as part of the reply, and each is as tall as a thumb.
      const next = el(
        'ul',
        'plan-steps',
        ...choices.map(({ label, take }) => el('li', '', button('plain', null, take, label))),
      )
      next.setAttribute('aria-label', t('What next', 'Ano ang susunod', 'E adesso'))
      next.style.setProperty('--i', String(lines.length))
      root.replaceChildren(
        ...(you ? [el('p', 'you-said', you)] : []),
        ...said,
        ...(choices.length ? [next] : []),
      )
    },
  }
}
