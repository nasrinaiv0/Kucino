/**
 * The shape of a piece of glass with round edges, as a picture that tells the graphics chip where
 * to look for each dot behind it: red is left and right, green is up and down, and the middle
 * grey is straight through. Towards the edge the glass curves, so what lies there is taken from
 * further in, and seems to bend around the rim. The curve is a quarter of a circle, as in React
 * Bits' glass surface.
 */
export type Curve = {
  width: number
  height: number
  radius: number
  /** How far in from the edge the glass is curved. */
  depth: number
}
const STRAIGHT = 127.5

export function curve({ width, height, radius, depth }: Curve) {
  const dots = new Uint8ClampedArray(width * height * 4)
  const round = Math.min(radius, width / 2, height / 2)
  const rim = Math.max(1, Math.min(depth, width / 2, height / 2))
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++) {
      const x = column + 0.5 - width / 2
      const y = row + 0.5 - height / 2
      // From the centre of the nearest corner. Below zero is the straight part of a side.
      const across = Math.abs(x) - (width / 2 - round)
      const down = Math.abs(y) - (height / 2 - round)
      const corner = across > 0 && down > 0
      const far = corner ? Math.hypot(across, down) : Math.max(across, down)
      const steep = Math.min(1, Math.max(0, 1 + (far - round) / rim))
      const bent = 1 - Math.sqrt(1 - steep * steep)
      const side = corner ? across / far : across > down ? 1 : 0
      const end = corner ? down / far : across > down ? 0 : 1
      const at = (row * width + column) * 4
      dots[at] = STRAIGHT - Math.sign(x) * side * bent * STRAIGHT
      dots[at + 1] = STRAIGHT - Math.sign(y) * end * bent * STRAIGHT
      dots[at + 2] = STRAIGHT
      dots[at + 3] = 255
    }
  return dots
}
