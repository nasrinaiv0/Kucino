import { ArrowUp } from 'lucide'
import { glass } from '../shell/material.ts'
import { button, el, icon, t } from '../ui.ts'

const LONGEST = 300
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
/** Where a request is typed. It rides above the keyboard, which on phones covers the page's foot. */
export function composer(send: (text: string) => void) {
  const field = el('input', '')
  field.type = 'text'
  field.maxLength = LONGEST
  field.autocomplete = 'off'
  field.enterKeyHint = 'send'
  const hint = t('Budget, people, meal…', 'Badyet, tao, kainan…', 'Budget, persone, pasto…')
  field.placeholder = hint
  field.setAttribute(
    'aria-label',
    t('Tell Kucino what you need', 'Sabihin sa Kucino ang kailangan mo', 'Di’ a Kucino cosa ti serve'),
  )
  const go = button('circle send', t('Send', 'Ipadala', 'Invia'), () => submit(), icon(ArrowUp, 19))
  go.disabled = true
  const form = glass(el('form', 'composer', field, go))
  function submit() {
    const text = field.value.trim()
    if (!text) return
    field.value = ''
    go.disabled = true
    // Puts the keyboard away, so the answer is not hidden behind it.
    field.blur()
    send(text)
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    submit()
  })
  field.addEventListener('input', () => {
    go.disabled = !field.value.trim()
  })
  // The keyboard shrinks what can be seen, not the page, so the bar is lifted by what it hides.
  const view = window.visualViewport
  const lift = () => {
    if (!view) return
    const hidden = Math.max(0, window.innerHeight - view.height - view.offsetTop)
    form.style.setProperty('--keyboard', `${hidden}px`)
    form.classList.toggle('typing', hidden > 0)
  }
  view?.addEventListener('resize', lift)
  view?.addEventListener('scroll', lift)
  return {
    root: form,
    ask(text: string) {
      field.value = text
      submit()
    },
    dispose() {
      view?.removeEventListener('resize', lift)
      view?.removeEventListener('scroll', lift)
    },
  }
}
