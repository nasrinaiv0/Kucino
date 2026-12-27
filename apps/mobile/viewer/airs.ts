import type { Air } from './steam.ts'

/** What rises or falls from each dish. A visual cue, never a sign that food is safe. */
const AIR = new Map<string, Air>([
  ...[
    'adobo',
    'aglio',
    'kare',
    'pancit',
    'sinigang',
    'sinigang_beef',
    'sinigang_chicken',
    'sinigang_lamb',
    'tinola',
  ].map((id) => [id, 'hot'] as const),
  ['gelato', 'cold'],
  ['halo', 'cold'],
])
export const airOf = (id: string) => AIR.get(id) ?? null
