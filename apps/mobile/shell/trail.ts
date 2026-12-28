/**
 * Which page each page beside the tabs was opened from, so that its arrow leads back there and
 * not always to the same place. Coming back to a page from one it had opened changes nothing.
 */
const from = new Map<string, string>()

/** The page above a page when nothing is known of how it was reached: its address, one part shorter. */
export function above(address: string, top: string) {
  const parts = address.split('/')
  return parts.length > 2 ? parts.slice(0, -1).join('/') : top
}
/**
 * Notes that `page` is shown after `before`, and says where its arrow leads. `top` is the page
 * above the outermost one. Returns whether the arrow leads to the page shown just before.
 */
export function openedFrom(page: string, before: string, top: string) {
  const back = (address: string) => from.get(address) ?? above(address, top)
  const returning = before !== '' && back(before) === page
  if (before && before !== page && !returning) from.set(page, before)
  return { href: back(page), behind: before !== '' && back(page) === before }
}
/** Only for tests: the app itself never forgets within one visit. */
export const forgetTrail = () => from.clear()
