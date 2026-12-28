/**
 * How a dish does on the UK nutrient profiling model of 2004/2005, turned into a percentage the way
 * published research does it: 70 less twice its points. An estimate from the recipe's own amounts,
 * and no medical advice.
 */
export type Level = 'good' | 'middling' | 'poor'
/** 1 to 100. The better, the higher. */
export type Health = { score: number; level: Level }
/** From here on the model does not call a food "less healthy": 3 points or fewer. */
export const GOOD = 64
/** Below this it has 11 points or more, where the French label that uses the same points gives a D. */
export const MIDDLING = 50
