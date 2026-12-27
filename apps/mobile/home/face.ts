import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { framed } from '../gallery/framed.ts'
import { miniOf } from '../gallery/mini.ts'
import { photosFor } from '../gallery/photos.ts'
import { picture } from '../ui.ts'
import { still, stillFor, toneOfStill } from '../viewer/still.ts'

/** A model looks best a little closer than its still, so that the food fills the card. */
type Size = 'small' | 'card' | 'large'
const CLOSER = 'model framed'
/**
 * What a dish looks like on a card. The owner's own picture of it where there is one, or else
 * its 3D still, standing on a fill taken from the dish. `small` is for circles and rows.
 */
export function dishFace(card: RecipeCard, size: Size = 'card') {
  const photo = photosFor(card.id)[0]
  if (photo) {
    const thumb = size === 'small' ? miniOf(photo.thumb) : photo.thumb
    return { image: size === 'large' ? framed(photo) : picture(thumb), tone: photo.tone }
  }
  if (!card.preview) return null
  const { url } = card.preview
  const image = still(card.id, size === 'large' ? url : stillFor(card.id, url, size))
  image.className = CLOSER
  return { image, tone: toneOfStill(card.id) }
}
export const pictured = (card: RecipeCard) => photosFor(card.id).length > 0
