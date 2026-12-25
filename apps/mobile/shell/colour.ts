/** Red, green, blue and opacity from 0 to 1, out of a computed colour. */
export function channels(color: string) {
  const numbers = (color.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number)
  const top = color.startsWith('rgb') ? 255 : 1
  const [red = 0, green = 0, blue = 0, opacity = 1] = numbers
  return [red / top, green / top, blue / top, opacity]
}
