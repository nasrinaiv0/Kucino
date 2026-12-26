import { picture } from '../ui.ts'
import type { Focus, Photo } from './photos.ts'

const MIDDLE: Focus = [0.5, 0.5, 1]
/**
 * The whole picture, placed so that its best part is in view whatever shape its box is or
 * becomes. The box needs the class `box`; styles/pages.css does the arithmetic.
 */
export function framed(photo: Pick<Photo, 'src' | 'width' | 'height' | 'focus'>, alt = '') {
  const image = picture(photo.src, alt, 'framed')
  const [x, y, zoom] = photo.focus ?? MIDDLE
  const place = { x, y, zoom, shape: photo.width / photo.height }
  for (const [name, value] of Object.entries(place)) image.style.setProperty(`--${name}`, String(value))
  return image
}
