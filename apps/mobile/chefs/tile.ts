import { photoCard } from '../shell/card.ts'
import { el, picture } from '../ui.ts'
import { type Chef, chefPath } from './chefs.ts'

export function chefTile(chef: Chef, origin: (country: string) => string) {
  // The small one is not sharp enough for a card of this size.
  const image = picture(chef.photo.src)
  image.loading = 'lazy'
  image.style.objectPosition = chef.focus
  const tile = el('a', 'chef-tile')
  tile.href = chefPath(chef.id)
  return photoCard(tile, {
    subject: `chef-${chef.id}`,
    image,
    tone: chef.photo.tone,
    title: chef.name,
    note: origin(chef.country),
  })
}
