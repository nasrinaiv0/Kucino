import { button, el, fill, picture, t } from '../ui.ts'
import { openPhotos } from './lightbox.ts'
import { AI_IMAGE, type Photo } from './photos.ts'

/** Says what kind of pictures these are, so an AI image never passes for a photo. */
function origin(photos: Photo[]) {
  const made = photos.filter((photo) => photo.license === AI_IMAGE).length
  if (!made)
    return t(
      'Real dishes by other cooks. Yours may look different.',
      'Totoong luto ng iba. Maaaring iba ang sa iyo.',
      'Piatti veri di altri cuochi. Il tuo può essere diverso.',
    )
  if (made === photos.length)
    return t(
      'AI images of this recipe. Yours may look different.',
      'Mga larawang gawa ng AI para sa resiping ito. Maaaring iba ang sa iyo.',
      'Immagini di questa ricetta create con l’IA. Il tuo può essere diverso.',
    )
  return t(
    'AI images and real dishes by other cooks. Yours may look different.',
    'Mga larawang gawa ng AI at totoong luto ng iba. Maaaring iba ang sa iyo.',
    'Immagini create con l’IA e piatti veri di altri cuochi. Il tuo può essere diverso.',
  )
}

export function photoStrip(photos: Photo[], dish: string) {
  if (!photos.length) return null
  const list = el('ul', 'strip')
  const root = el(
    'section',
    'photos',
    el('h2', '', t('Photos', 'Mga larawan', 'Foto')),
    el('p', 'quiet', origin(photos)),
    list,
  )
  const shown = [...photos]
  for (const photo of photos) {
    const image = picture(photo.thumb, '')
    image.loading = 'lazy'
    const open = button('shot', null, () => openPhotos(shown, shown.indexOf(photo), open, dish), image)
    const item = el('li', '', open)
    open.setAttribute(
      'aria-label',
      fill(
        t(
          'Enlarge photo {n} / {total}, {dish}',
          'Palakihin ang larawan {n} / {total}, {dish}',
          'Ingrandisci foto {n} / {total}, {dish}',
        ),
        { n: photos.indexOf(photo) + 1, total: photos.length, dish },
      ),
    )
    // A photo that cannot load is removed rather than shown as an empty tile.
    image.addEventListener('error', () => {
      shown.splice(shown.indexOf(photo), 1)
      item.remove()
      if (!shown.length) root.hidden = true
    })
    list.append(item)
  }
  return root
}
