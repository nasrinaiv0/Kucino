/** Cuts the small picture for a card out of a large one, around the part that looks best. */
import sharp from 'sharp'
import type { Focus } from '../apps/mobile/gallery/photos.ts'

/** The shape of a card's picture. Circles and rows show the middle of it. */
export const TILE = { width: 720, height: 900 } as const
/** The name of a dish covers the foot of its card, so the best part stands above the middle. */
const REST = 0.42
/** The width of the same picture in a circle or a row, sharp on a phone with three dots to a pixel. */
export const MINI = 288
/** The width of a 3D dish's still on a card. The full one is only for the place where the dish turns. */
export const CARD = 720
const clamp = (value: number, most: number) => Math.round(Math.max(0, Math.min(most, value)))

/** The part of a picture to cut: as large as it can be, less any zoom, and never past an edge. */
export function region(width: number, height: number, [x, y, zoom]: Focus = [0.5, 0.5, 1]) {
  const shape = TILE.width / TILE.height
  const w = Math.min(width, height * shape) / zoom
  const h = w / shape
  return {
    left: clamp(x * width - w / 2, width - Math.round(w)),
    top: clamp(y * height - h * REST, height - Math.round(h)),
    width: Math.round(w),
    height: Math.round(h),
  }
}
export async function tile(image: Buffer, focus?: Focus) {
  const { width, height } = await sharp(image).metadata()
  return sharp(image)
    .extract(region(width, height, focus))
    .resize(TILE)
    .webp({ quality: 80 })
    .toBuffer()
}
/** A smaller copy of a picture that is already cut. */
export const mini = (image: Buffer) => sharp(image).resize({ width: MINI }).webp({ quality: 78 }).toBuffer()
export const stillAt = (image: Buffer, width: number) =>
  sharp(image).resize({ width }).webp({ quality: 82, alphaQuality: 90 }).toBuffer()
