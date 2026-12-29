import { alsoCookedBy } from '../chefs/mark.ts'
import { soonCaution, warning } from '../diet/sign.ts'
import { allergyNotice, labelNote } from '../facts/allergy.ts'
import { alcoholNotice, dangerNotice, expertFirst, withExpert } from '../facts/danger.ts'
import { beside } from '../gallery/beside.ts'
import { framed } from '../gallery/framed.ts'
import { openPhotos } from '../gallery/lightbox.ts'
import { enlargeName, madeByAI } from '../gallery/made.ts'
import type { Photo } from '../gallery/photos.ts'
import { photoStrip } from '../gallery/strip.ts'
import { healthRing } from '../health/ring.ts'
import { backLink, type Way } from '../shell/back.ts'
import type { Page } from '../shell/page.ts'
import { button, el, picture, t } from '../ui.ts'
import type { Soon } from './dishes.ts'
import { Plate } from './plate.ts'
import { menuRecipe, type Serve } from './recipe.ts'
import { soonName } from './shelf.ts'

/** One dish of the menu, with its recipe if it has one, or else to look forward to. Someone who came from a chef (`from`) goes back to that chef. */
export function soonPage(
  dish: Soon,
  origin: (country: string) => string,
  from: Way | null,
  serve: Serve,
): Page {
  const { name, photos, ingredients, finished } = dish
  const [lead] = photos
  const caution = soonCaution(dish)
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
  const raw = finished && ingredients && enlarge(ingredients, 'shot', picture(ingredients.src))
  const home = el('p', 'place', dish.country.map(origin).join(', '))
  // The recipe knows the town or the region too.
  const recipe = dish.recipe
    ? menuRecipe(
        serve,
        raw,
        (place) => {
          home.textContent = [...dish.country.map(origin), place].join(', ')
        },
        dish.danger && ((go) => withExpert(dish.danger, go)),
      )
    : null
  const sign = caution && el('p', 'dish-caution', warning(caution))
  const strip = finished ? photoStrip(photos, name, madeByAI()) : null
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
        el('div', 'dish-head', el('div', '', el('h1', '', name), home), healthRing(dish.health)),
        dangerNotice(dish.danger),
        alcoholNotice(dish.alcohol),
        recipe
          ? allergyNotice(dish, sign)
          : caution && el('p', 'dish-caution', warning(caution), el('span', 'quiet', labelNote())),
        alsoCookedBy(dish.id),
        recipe?.root ?? el('p', 'summary', soonName()),
        !recipe && dish.danger && el('p', 'quiet expert-first', expertFirst()),
        strip ?? el('p', 'quiet', madeByAI()),
        !recipe &&
          raw &&
          el('section', 'raw-picture', el('h2', '', t('Ingredients', 'Mga sangkap', 'Ingredienti')), raw),
      ),
    ),
    from ? backLink(from.href, from.name) : backLink('#/explore', t('Explore', 'Tuklasin', 'Esplora')),
  )
  const unseat = beside(strip, frame)
  const dispose = () => {
    unseat()
    plate?.dispose()
    recipe?.dispose()
  }
  return { root, title: `${name} · Kucino`, dispose }
}
