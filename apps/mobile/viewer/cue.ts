import { LABEL_MS } from './choreo.ts'

// Names and amounts over the picture. Each arrives once its ingredient has landed and
// leaves before the ingredient does, so words never hang over food that is still moving.

const LEAVE_MS = 120
const RISE = 'translateY(5px) scale(0.97)'
const SINK = 'translateY(3px)'

/** `still` is for people who asked for less motion: the name fades, and does not move. */
export function arrive(node: HTMLElement, still: boolean) {
  node.animate(still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: RISE }, { opacity: 1 }], {
    duration: LABEL_MS,
    easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    fill: 'backwards',
  })
}

/** Fades a name out from however it looks now, then takes it away. It can no longer be used. */
export function leave(node: HTMLElement, still: boolean) {
  node.inert = true
  const gone = () => node.remove()
  // Only where it ends is given, so it starts from where an unfinished arrival left it.
  node
    .animate(still ? [{ opacity: 0 }] : [{ opacity: 0, transform: SINK }], {
      duration: LEAVE_MS,
      easing: 'ease-in',
      fill: 'forwards',
    })
    .finished.then(gone, gone)
}
