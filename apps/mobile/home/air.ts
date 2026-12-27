import { el } from '../ui.ts'
import type { Air } from '../viewer/steam.ts'

/** Moments of one stream of vapour in its picture (tools/air/steam.cpp). Each fades into the next. */
const MOMENTS = 4
/** What rises from hot food or falls from ice, in front of its dish. styles/air.css moves it. */
export const vapour = (air: Air) =>
  el('span', `vapour ${air}`, ...Array.from({ length: MOMENTS }, () => el('i')))
