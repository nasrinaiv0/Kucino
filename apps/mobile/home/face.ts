import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { framed } from '../gallery/framed.ts'
import { photosFor } from '../gallery/photos.ts'
import { picture } from '../ui.ts'
import { still, toneOfStill } from '../viewer/still.ts'

/** A model looks best a little closer than its still, so that the food fills the card. */
const CLOSER = 'model framed'
/**
 * What a dish looks like on a card. The owner's own picture of it where there is one, or else
 * its 3D still, standing on a fill taken from the dish.
 */
export function dishFace(card: RecipeCard, size: 'card' | 'large' = 'card') {
  const photo = photosFor(card.id)[0]
  if (photo) return { image: size === 'large' ? framed(photo) : picture(photo.thumb), tone: photo.tone }
  if (!card.preview) return null
  const image = still(card.id, card.preview.url)
  image.className = CLOSER
  return { image, tone: toneOfStill(card.id) }
}
export const pictured = (card: RecipeCard) => photosFor(card.id).length > 0
