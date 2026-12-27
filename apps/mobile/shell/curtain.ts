/**
 * The welcome lies over the whole app like a curtain. Starting the glass holds up the graphics
 * chip, and a film would stand still for it, so what is heavy and cannot be seen waits here.
 */
let up = Promise.resolve()

/** Lets the curtain down. What it returns takes it up again. */
export function curtain() {
  let raise = () => {}
  up = new Promise((resolve) => {
    raise = resolve
  })
  return () => raise()
}
export const curtainUp = () => up
