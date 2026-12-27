/**
 * Lets the browser unpack a picture beside the page instead of in it. The glass kit copies every
 * picture that lies under a piece of glass. Made from an image element, each copy is unpacked at
 * once, and the page stands still for it. Made from the file, which is in the browser's cache by
 * then, it is not.
 */
const PACKED = /\.(?:webp|avif)$|^\/media\//

export function decodeAside() {
  const make = window.createImageBitmap.bind(window)
  const file = async (image: HTMLImageElement, options?: ImageBitmapOptions) => {
    const answer = await fetch(image.currentSrc, { cache: 'force-cache' })
    if (!answer.ok) throw new Error('Unavailable picture')
    return make(await answer.blob(), options)
  }
  const aside = (source: ImageBitmapSource, ...rest: (number | ImageBitmapOptions | undefined)[]) => {
    const [options] = rest
    if (source instanceof HTMLImageElement && typeof options === 'object') {
      const url = new URL(source.currentSrc || location.href)
      if (url.origin === location.origin && PACKED.test(url.pathname))
        return file(source, options).catch(() => make(source, options))
    }
    return Reflect.apply(make, window, [source, ...rest])
  }
  Object.defineProperty(window, 'createImageBitmap', { value: aside, configurable: true, writable: true })
}
