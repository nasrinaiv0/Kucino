import { framed } from '../gallery/framed.ts'
import { openPhotos } from '../gallery/lightbox.ts'
import { enlargeName, madeByAI } from '../gallery/made.ts'
import type { Photo } from '../gallery/photos.ts'
import { photoStrip } from '../gallery/strip.ts'
import { ArrowLeft } from '../icons.ts'
import { glass } from '../shell/material.ts'
import type { Page } from '../shell/page.ts'
import { button, el, icon, picture, t } from '../ui.ts'
import type { Soon } from './dishes.ts'
import { Plate } from './plate.ts'
import { soonName } from './shelf.ts'

/** One dish to look forward to: its pictures, its name and where it is from. */
export function soonPage(dish: Soon, origin: (country: string) => string): Page {
  const { name, photos, ingredients, finished } = dish
  const [lead] = photos
  const enlarge = (photo: Photo, look: string, image: HTMLImageElement) => {
    const open = button(
      look,
      enlargeName(photos.indexOf(photo) + 1, photos.length, name),
      () => openPhotos(photos, photos.indexOf(photo), open, name),
      image,
    )
    return open
  }
  const plate = dish.plate && new Plate(name, dish.plate)
  const frame = plate?.root ?? (lead && enlarge(lead, 'chef-portrait box', framed(lead)))
  if (frame) frame.dataset.subject = dish.id
  const back = glass(el('a', 'circle back', icon(ArrowLeft, 21)))
  back.href = '#/explore'
  back.setAttribute('aria-label', t('Explore', 'Tuklasin', 'Esplora'))
  const root = el(
    'main',
    'page chef dish',
    el(
      'div',
      'page-scroll',
      frame,
      el(
        'article',
        'chef-text',
        el('h1', '', name),
        el('p', 'place', dish.country.map(origin).join(', ')),
        el('p', 'summary', soonName()),
        finished ? photoStrip(photos, name, madeByAI()) : el('p', 'quiet', madeByAI()),
        finished &&
          ingredients &&
          el(
            'section',
            'raw-picture',
            el('h2', '', t('Ingredients', 'Mga sangkap', 'Ingredienti')),
            enlarge(ingredients, 'shot', picture(ingredients.src)),
          ),
      ),
    ),
    back,
  )
  return { root, title: `${name} · Kucino`, dispose: () => plate?.dispose() }
}
