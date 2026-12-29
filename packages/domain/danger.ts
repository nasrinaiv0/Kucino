/**
 * Dishes with a food that is poisonous until it is prepared the right way, from content/danger.json.
 * That file is the one place that says which dishes and why: the pages, the cards, the planner and
 * the question before cooking all follow it. The words for each poison are in apps/mobile/facts/danger.ts.
 */
export const POISONS = ['cassava', 'ackee', 'fiddlehead'] as const
export type Poison = (typeof POISONS)[number]
export type Dangers = Readonly<Record<string, Poison>>
