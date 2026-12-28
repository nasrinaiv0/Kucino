import { isIPv4, isIPv6 } from 'node:net'

/**
 * Who a request comes from, for the brakes: the address it was sent from, and nothing a caller
 * can make up. One home connection has a whole /64 of the new kind of address, so all of it is one
 * caller. What is no address is one caller for everybody, so that words open no new count.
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
  const old = /^::ffff:([0-9.]+)$/i.exec(text)?.[1]
  if (old && isIPv4(old)) return old
  const [head = '', tail] = text.split('::')
  const first = head ? head.split(':') : []
  // `::` stands for the groups that are missing. Only the first four are looked at.
  const groups = tail === undefined ? first : [...first, '0', '0', '0', '0']
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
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
