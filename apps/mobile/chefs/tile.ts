import { el, picture } from '../ui.ts'
import type { Chef } from './chefs.ts'

export function chefTile(chef: Chef, origin: (country: string) => string) {
  const portrait = picture(chef.photo.thumb)
  portrait.loading = 'lazy'
  portrait.style.objectPosition = chef.focus
  const frame = el('span', 'portrait', portrait)
  frame.dataset.subject = `chef-${chef.id}`
  const tile = el('a', 'chef-tile', frame, el('strong', '', chef.name), el('small', '', origin(chef.country)))
  tile.href = `#/chefs/${chef.id}`
  return tile
}
