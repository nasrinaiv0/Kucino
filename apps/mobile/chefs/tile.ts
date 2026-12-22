import { photoCard } from '../shell/card.ts'
import { el, picture } from '../ui.ts'
import type { Chef } from './chefs.ts'

export function chefTile(chef: Chef, origin: (country: string) => string) {
  const image = picture(chef.photo.thumb)
  image.loading = 'lazy'
  image.style.objectPosition = chef.focus
  const tile = el('a', 'chef-tile')
  tile.href = `#/chefs/${chef.id}`
  return photoCard(tile, {
    subject: `chef-${chef.id}`,
    image,
    tone: chef.photo.tone,
    title: chef.name,
    note: origin(chef.country),
  })
}
