/** An address to write to, as words, with a button that copies it. */
import { Check, Stack } from '../icons.ts'
import { fill } from '../shell/words.ts'
import { action, announce, el, icon, t } from '../ui.ts'

/** The way that works where the page may not write to the clipboard by itself, as in some web views. */
function byHand(text: string) {
  const field = el('textarea', 'sr')
  field.value = text
  field.readOnly = true
  document.body.append(field)
  field.select()
  const done = document.execCommand('copy')
  field.remove()
  return done
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return byHand(text)
  }
}
export function mailRow(name: string, address: string) {
  const label = t('Copy', 'Kopyahin', 'Copia')
  const press = action(
    label,
    Stack,
    async () => {
      const done = await copy(address)
      if (done) press.replaceChildren(icon(Check), el('span', '', t('Copied', 'Nakopya na', 'Copiato')))
      announce(
        done
          ? fill(t('{address} copied', 'Nakopya ang {address}', '{address} copiato'), { address })
          : t(
              'Press and hold the address to copy it.',
              'Pindutin nang matagal ang address para kopyahin.',
              'Tieni premuto l’indirizzo per copiarlo.',
            ),
      )
    },
    'secondary',
  )
  press.setAttribute(
    'aria-label',
    fill(t('Copy {address}', 'Kopyahin ang {address}', 'Copia {address}'), { address }),
  )
  return el(
    'div',
    'reading-mail',
    el('p', '', el('strong', '', name), el('span', 'reading-address', address)),
    press,
  )
}
