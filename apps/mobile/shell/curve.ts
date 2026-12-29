/**
 * The shape of a piece of glass with round edges, as a picture that tells the graphics chip where
 * to look for each dot behind it: red is left and right, green is up and down, and the middle
 * grey is straight through. Towards the edge the glass curves, so what lies there is taken from
 * further in, and seems to bend around the rim. The curve is a quarter of a circle.
 */
export type Curve = {
  width: number
  height: number
  radius: number
  /** How far in from the edge the glass is curved. */
  depth: number
  /** Not zero for a lens: how much it enlarges inside its rim, for what it squeezes into the rim. */
  pull: number
  /** Room around the piece in the picture, on every side. */
  margin: number
}
/** How far the edge moves what is seen, in shares of the most it does: 0 where it begins, 1 at the
    rim. Glass looks further in. A lens does so for a while, which enlarges, and then turns round:
    at its very rim it looks out past itself, so all that lies there is squeezed into a thin band
    that follows the whole outline. shaders.ts has the same for Safari. */
export const bow = (steep: number, pull: number) =>
  pull ? pull * steep ** 2 - (pull + 1) * steep ** 12 : 1 - Math.sqrt(1 - steep * steep)
const STRAIGHT = 127.5
/** The soft part of the edge and the change to the clear one, in shares of the depth. */
const [MISTY, CLEARS] = [0.4, 0.45]

export function curve({ width: wide, height: tall, radius, depth, pull, margin }: Curve) {
  const dots = new Uint8ClampedArray(wide * tall * 4)
  const [width, height] = [wide - 2 * margin, tall - 2 * margin]
  const round = Math.min(radius, width / 2, height / 2)
  const rim = Math.max(1, Math.min(depth, width / 2, height / 2))
  for (let row = 0; row < tall; row++)
    for (let column = 0; column < wide; column++) {
      const x = column + 0.5 - wide / 2
      const y = row + 0.5 - tall / 2
      // From the centre of the nearest corner. Below zero is the straight part of a side.
      const across = Math.abs(x) - (width / 2 - round)
      const down = Math.abs(y) - (height / 2 - round)
      const corner = across > 0 && down > 0
      const far = corner ? Math.hypot(across, down) : Math.max(across, down)
      const steep = Math.min(1, Math.max(0, 1 + (far - round) / rim))
      const bent = bow(steep, pull)
      const side = corner ? across / far : across > down ? 1 : 0
      const end = corner ? down / far : across > down ? 0 : 1
      const at = (row * wide + column) * 4
      dots[at] = STRAIGHT - Math.sign(x) * side * bent * STRAIGHT
      dots[at + 1] = STRAIGHT - Math.sign(y) * end * bent * STRAIGHT
      // How clear it is there: nothing at the rim, all of it further in (bend.ts softens the rest).
      dots[at + 2] = ((1 - steep - MISTY) / CLEARS) * 255
      dots[at + 3] = 255
    }
  return dots
}
