import { GOOD, type Level, MIDDLING } from '../../../packages/contracts/health.ts'

export const levelOf = (score: number): Level =>
  score >= GOOD ? 'good' : score >= MIDDLING ? 'middling' : 'poor'

/** The hues of each colour, from its worst dish to its best. Red never looks yellow, nor yellow green. */
const HUES: Record<Level, { from: number; to: number; least: number; most: number }> = {
  poor: { from: 24, to: 44, least: 1, most: MIDDLING - 1 },
  middling: { from: 78, to: 96, least: MIDDLING, most: GOOD - 1 },
  good: { from: 128, to: 150, least: GOOD, most: 100 },
}
/** Where a score stands on the way from red through yellow to green, as an OKLCH hue in degrees. */
export function hueOf(score: number) {
  const { from, to, least, most } = HUES[levelOf(score)]
  const along = Math.min(1, Math.max(0, (score - least) / (most - least)))
  return Math.round(from + (to - from) * along)
}
