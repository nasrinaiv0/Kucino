/** The best part of a picture: how far across, how far down, and how much closer to come. */
export type Focus = readonly [x: number, y: number, zoom: number]
/** The pictures of each dish, baked in at build time by tools/menu.ts and tools/photos.ts. */
export type Photo = {
  src: string
  thumb: string
  width: number
  height: number
  title: string
  author: string
  license: string
  licenseURL: string | null
  /** Null only for the owner's own and AI pictures, which have nowhere to link to. */
  source: string | null
  /** The photo's own lower colour, dark enough for white text. */
  tone: string
  /** Where nobody has chosen one, the middle is shown. */
  focus?: Focus
}

declare const __PHOTOS__: unknown

/** Pictures made by an image model. The app always says so. */
export const AI_IMAGE = 'AI image'
const UNSOURCED: readonly unknown[] = ['Own photo', AI_IMAGE]

const local = /^\/[a-zA-Z0-9_-]+\.(?:webp|avif)$/
const hex = /^#[0-9a-f]{6}$/
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const secure = (value: unknown) => text(value) && value.startsWith('https://')
const size = (value: unknown) => Number.isInteger(value) && Number(value) > 0
const best = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value) && value.length === 3 && value.every((part) => Number.isFinite(part)))

function isPhoto(value: unknown): value is Photo {
  if (typeof value !== 'object' || value === null) return false
  const photo: Partial<Record<keyof Photo, unknown>> = value
  return (
    text(photo.src) &&
    local.test(photo.src) &&
    text(photo.thumb) &&
    local.test(photo.thumb) &&
    size(photo.width) &&
    size(photo.height) &&
    text(photo.title) &&
    text(photo.author) &&
    text(photo.license) &&
    text(photo.tone) &&
    hex.test(photo.tone) &&
    best(photo.focus) &&
    (photo.licenseURL === null || secure(photo.licenseURL)) &&
    (secure(photo.source) || (photo.source === null && UNSOURCED.includes(photo.license)))
  )
}

/** Anything that does not look exactly like a photo record is left out. */
export function photosFor(
  recipe: string,
  library: unknown = typeof __PHOTOS__ === 'undefined' ? null : __PHOTOS__,
): Photo[] {
  if (typeof library !== 'object' || library === null || !Object.hasOwn(library, recipe)) return []
  const found: unknown = Reflect.get(library, recipe)
  return Array.isArray(found) ? found.filter(isPhoto) : []
}
