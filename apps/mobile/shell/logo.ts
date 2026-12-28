import { draw } from './draw.ts'
import { BOX, CHEF } from './mark.ts'

/** Kucino's logo: the mark alone, with nothing behind it. It takes the colour of the text beside it. */
export const logo = (size: number) => draw(CHEF, size, BOX)
