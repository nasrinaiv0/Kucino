/**
 * The small copy of a card's picture, for circles and rows (tools/crop.ts makes both). A photo from
 * elsewhere has none and stays as it is. Pure, because the build names the files with it.
 */
export const miniOf = (thumb: string) => thumb.replace('-tile-', '-mini-')
