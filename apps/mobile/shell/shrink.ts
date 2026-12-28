/**
 * Small copies of the pictures on the page, for the glass that draws what is behind it (pane.ts).
 * A worker reads the file, which the browser has kept from showing it, unpacks and shrinks it.
 * Done from the picture on the page itself, Safari may unpack it in the middle of a scroll.
 */
const WORK = `onmessage = async ({ data: [key, url, width, height] }) => {
  let small = null
  try {
    const answer = await fetch(url, { cache: 'force-cache' })
    const size = { resizeWidth: width, resizeHeight: height, resizeQuality: 'medium' }
    if (answer.ok) small = await createImageBitmap(await answer.blob(), size)
  } catch {}
  postMessage([key, small], small ? [small] : [])
}`
/** How much is kept, in dots: about 12 MB. A square that is drawn again may need one again. */
const MOST = 3_000_000
/** No copy is wider or taller, whatever the window. */
const LARGEST = 1024

/** A picture on its way is its name for now, and null never comes. */
export type Small = ImageBitmap | string | null

export function shrinker(arrived: (name: string) => void) {
  const known = new Map<string, Small>()
  let held = 0
  const address = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' }))
  const worker = new Worker(address)
  worker.addEventListener('message', ({ data }: MessageEvent<[string, ImageBitmap | null]>) => {
    const [key, small] = data
    known.set(key, small)
    if (small) held += small.width * small.height
    for (const [old, one] of known) {
      if (held <= MOST) break
      if (!(one instanceof ImageBitmap) || old === key) continue
      held -= one.width * one.height
      one.close()
      known.delete(old)
    }
    arrived(key)
  })
  worker.addEventListener('error', () => {
    for (const [key, one] of known) {
      if (typeof one !== 'string') continue
      known.set(key, null)
      arrived(key)
    }
  })
  return (image: HTMLImageElement, width: number, height: number): Small => {
    const { href, origin } = new URL(image.currentSrc, location.href)
    if (origin !== location.origin) return null
    const scale = Math.min(1, LARGEST / Math.max(width, height))
    const size = [width, height].map((one) => Math.max(1, Math.round(one * scale)))
    const key = `${href} ${size.join(' ')}`
    const one = known.get(key)
    if (one !== undefined) {
      // The last one asked for is the last one to go.
      known.delete(key)
      known.set(key, one)
      return one
    }
    known.set(key, key)
    worker.postMessage([key, href, ...size])
    return key
  }
}
