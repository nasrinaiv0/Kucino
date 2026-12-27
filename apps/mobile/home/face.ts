import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { framed } from '../gallery/framed.ts'
import { photosFor } from '../gallery/photos.ts'
import { picture } from '../ui.ts'
import { airOf } from '../viewer/airs.ts'
import { behindStill, cardStill, toneOfStill } from '../viewer/still.ts'
import { vapour } from './air.ts'

/** A model looks best a little closer than its still, so that the food fills the card. */
const CLOSER = 'model framed'
/**
 * What a dish looks like on a card. The owner's own picture of it where there is one, or else
 * its 3D still, standing among the things it is made of.
 */
export function dishFace(card: RecipeCard, size: 'card' | 'large' = 'card') {
  const photo = photosFor(card.id)[0]
  if (photo)
    return {
      image: size === 'large' ? framed(photo) : picture(photo.thumb),
      behind: null,
      air: null,
      tone: photo.tone,
    }
  if (!card.preview) return null
  const image = cardStill(card.id, card.preview.url, size)
  image.className = CLOSER
  const air = size === 'large' ? airOf(card.id) : null
  return { image, behind: behindStill(card.id, size), air: air && vapour(air), tone: toneOfStill(card.id) }
}
export const pictured = (card: RecipeCard) => photosFor(card.id).length > 0
