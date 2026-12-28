import { isIPv4, isIPv6 } from 'node:net'

/** The eight groups of an address of the new kind, written out: `::` filled in, a dotted end as two. */
function groups(text: string): number[] {
  const [head = '', tail] = text.split('::')
  const read = (part: string) =>
    (part ? part.split(':') : []).flatMap((group) => {
      if (!group.includes('.')) return [Number.parseInt(group, 16)]
      const [a = 0, b = 0, c = 0, d = 0] = group.split('.').map(Number)
      return [a * 256 + b, c * 256 + d]
    })
  const [first, last] = [read(head), read(tail ?? '')]
  // `::` stands for as many empty groups as are missing from eight, wherever it is written.
  return [...first, ...Array<number>(Math.max(0, 8 - first.length - last.length)).fill(0), ...last]
}

/**
 * Who a request comes from, for the brakes: the address it was sent from, and nothing a caller
 * can make up. One home connection has a whole /64 of the new kind of address, so all of it is one
 * caller, and no more than that: the address is written out first, so that `2001:db8::5:…` and
 * `2001:db8::6:…`, two different connections, are not taken for one. An old address inside a new
 * one is the old address, however it is spelled. What is no address is one caller for everybody,
 * so that words open no new count.
 */
export function callerOf(address: string | undefined): string {
  const text =
    (address ?? '')
      .trim()
      .replace(/^\[(.*)\]$/, '$1')
      .split('%')[0] ?? ''
  if (text.length > 64) return 'unknown'
  if (isIPv4(text)) return text
  if (!isIPv6(text)) return 'unknown'
  const all = groups(text)
  const [high = 0, low = 0] = all.slice(6)
  if (all.slice(0, 5).every((group) => group === 0) && all[5] === 0xffff)
    return [high >> 8, high & 255, low >> 8, low & 255].join('.')
  return `${all
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(':')}::/64`
}

/**
 * On a hosted copy the server sees only the host, and the host says in `x-forwarded-for` whom it
 * heard. A caller can send that header too, so only the LAST entry is believed: the one the host
 * wrote itself, whether it puts its entry after the caller's or throws the caller's away.
 *
 * Every brake per caller rests on this. It holds on a host that writes the address it saw last
 * (Vercel, as its documentation is remembered here, replaces the header altogether: not tried).
 * Behind a host that writes something else last, all callers are one, and the brakes are one for
 * everybody. Review request, section 48.
 */
export function hostedCaller(forwarded: string | string[] | undefined): string {
  return callerOf([forwarded].flat().join(',').split(',').at(-1))
}
