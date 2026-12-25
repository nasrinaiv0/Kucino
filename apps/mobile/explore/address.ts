/**
 * Filters live in the address, so a filtered view can be shared, reloaded or returned to.
 * Only short plain words are read back, which keeps anything typed into a link out of the page.
 */
const WORD = /^[a-z0-9]{2,16}$/i

/** Reads one group of choices at a time out of an address such as `#/explore?type=soup,rice`. */
export function picker(hash: string) {
  const query = new URLSearchParams(hash.split('?')[1] ?? '')
  return (key: string) => new Set((query.get(key) ?? '').split(',').filter((value) => WORD.test(value)))
}
/** Groups with nothing chosen are left out, so an unfiltered view keeps its plain address. */
export function addressOf(
  path: string,
  groups: readonly (readonly [string, Iterable<string> | undefined])[],
) {
  const parts = groups.flatMap(([key, chosen]) => {
    const values = [...(chosen ?? [])]
    return values.length ? [`${key}=${values.join(',')}`] : []
  })
  return parts.length ? `${path}?${parts.join('&')}` : path
}
