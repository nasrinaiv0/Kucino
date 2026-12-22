import { button, el, picture, t } from '../ui.ts'
import { openPhotos } from './lightbox.ts'
import type { Photo } from './photos.ts'

export function photoStrip(photos: Photo[], dish: string) {
  if (!photos.length) return null
  const list = el('ul', 'strip')
  const root = el(
    'section',
    'photos',
    el('h2', '', t('Photos', 'Mga larawan', 'Foto')),
    el(
      'p',
      'quiet',
      t(
        'Real dishes by other cooks. Yours may look different.',
        'Totoong luto ng iba. Maaaring iba ang sa iyo.',
        'Piatti veri di altri cuochi. Il tuo può essere diverso.',
      ),
    ),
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
      `${t('Enlarge photo', 'Palakihin ang larawan', 'Ingrandisci foto')} ${photos.indexOf(photo) + 1} / ${photos.length}, ${dish}`,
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
