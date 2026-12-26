/** Cuts the small picture for a card out of a large one, around the part that looks best. */
import sharp from 'sharp'
import type { Focus } from '../apps/mobile/gallery/photos.ts'

/** The shape of a card's picture. Circles and rows show the middle of it. */
export const TILE = { width: 600, height: 750 } as const
/** The name of a dish covers the foot of its card, so the best part stands above the middle. */
const REST = 0.42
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
    .webp({ quality: 74 })
    .toBuffer()
}
