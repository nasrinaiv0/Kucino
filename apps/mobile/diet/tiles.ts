import { Check } from '../icons.ts'
import { button, type Child, el, icon, pressed } from '../ui.ts'

type Face = { name: string; image: Child; tone: string | undefined; on: boolean }
/** A photograph with a name on it, chosen or not. The tick says so as well as the light on it. */
export function photoTile(cls: string, { name, image, tone, on }: Face, press: (on: boolean) => void) {
  const photo = el('span', 'ask-art box', image)
  const node = button(
    `ask-photo ${cls}`,
    null,
    () => press(node.getAttribute('aria-pressed') !== 'true'),
    photo,
    el('strong', '', name),
    el('span', 'ask-tick', icon(Check, 28)),
  )
  if (tone) node.style.setProperty('--tone', tone)
  pressed(node, on)
  return node
}
