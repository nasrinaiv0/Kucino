import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { framed } from '../gallery/framed.ts'
import { miniOf } from '../gallery/mini.ts'
import { photosFor } from '../gallery/photos.ts'
import { picture } from '../ui.ts'
import { airOf } from '../viewer/airs.ts'
import { behindStill, cardStill, type Size, toneOfStill } from '../viewer/still.ts'
import { vapour } from './air.ts'

/** A model looks best a little closer than its still, so that the food fills the card. */
const CLOSER = 'model framed'
/**
 * What a dish looks like on a card. The owner's own picture of it where there is one, or else
 * its 3D still, standing among the things it is made of. `small` is for circles and rows.
 */
export function dishFace(card: RecipeCard, size: Size = 'card') {
  const photo = photosFor(card.id)[0]
  if (photo) {
    const thumb = size === 'small' ? miniOf(photo.thumb) : photo.thumb
    const image = size === 'large' ? framed(photo) : picture(thumb)
    return { image, behind: null, air: null, tone: photo.tone }
  }
  if (!card.preview) return null
  const image = cardStill(card.id, card.preview.url, size)
  image.className = CLOSER
  const air = size === 'large' ? airOf(card.id) : null
  return { image, behind: behindStill(card.id, size), air: air && vapour(air), tone: toneOfStill(card.id) }
}
export const pictured = (card: RecipeCard) => photosFor(card.id).length > 0
