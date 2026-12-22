/** Reviewed video tutorials for each dish, baked in at build time by tools/videos.ts. */
export type Video = { id: string; title: string; channel: string | null }

declare const __VIDEOS__: unknown

const identifier = /^[A-Za-z0-9_-]{11}$/

function isVideo(value: unknown): value is Video {
  if (typeof value !== 'object' || value === null) return false
  const video: Partial<Record<keyof Video, unknown>> = value
  return (
    typeof video.id === 'string' &&
    identifier.test(video.id) &&
    typeof video.title === 'string' &&
    video.title.length > 0 &&
    (video.channel === null || typeof video.channel === 'string')
  )
}

/** Anything that does not look exactly like a video record is left out. */
export function videosFor(
  recipe: string,
  library: unknown = typeof __VIDEOS__ === 'undefined' ? null : __VIDEOS__,
): Video[] {
  if (typeof library !== 'object' || library === null || !Object.hasOwn(library, recipe)) return []
  const found: unknown = Reflect.get(library, recipe)
  return Array.isArray(found) ? found.filter(isVideo) : []
}

/** YouTube's privacy-enhanced player. It is only requested after the viewer presses play. */
export const embedURL = (id: string) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`
