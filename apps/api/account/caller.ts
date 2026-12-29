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

/** A block of addresses, as `203.0.113.0/24` or `2001:db8::/32`: its first address as a number, and how many bits count. */
export type Block = { from: bigint; bits: number; old: boolean }
const number = (all: readonly number[]) => all.reduce((sum, group) => (sum << 16n) | BigInt(group), 0n)
function spelled(text: string): { value: bigint; old: boolean } | null {
  if (isIPv4(text)) {
    const [a = 0, b = 0, c = 0, d = 0] = text.split('.').map(Number)
    return { value: number([a * 256 + b, c * 256 + d]), old: true }
  }
  return isIPv6(text) ? { value: number(groups(text)), old: false } : null
}
/** The blocks out of a list with commas. What is no block is left out, so a slip opens nothing. */
export function readBlocks(list: string | undefined): Block[] {
  return (list ?? '').split(',').flatMap((one) => {
    const [address = '', length = ''] = one.trim().split('/')
    const found = spelled(address)
    const bits = /^\d{1,3}$/.test(length) ? Number(length) : -1
    // Nothing wider than a /8 or a /16: nobody's proxies are half the internet.
    return found && bits >= (found.old ? 8 : 16) && bits <= (found.old ? 32 : 128)
      ? [{ from: found.value, bits, old: found.old }]
      : []
  })
}
function within(address: string, blocks: readonly Block[]) {
  const found = spelled(address)
  if (!found) return false
  return blocks.some(({ from, bits, old }) => {
    const shift = BigInt((old ? 32 : 128) - bits)
    return old === found.old && from >> shift === found.value >> shift
  })
}

/**
 * On a hosted copy the server sees only the host, and the host says in `x-forwarded-for` whom it
 * heard. A caller can send that header too, so only the LAST entry is believed: the one the host
 * wrote itself. Vercel's documentation ("Request headers") says it overwrites the header with
 * the public address it saw and forwards none from outside.
 *
 * Where another proxy stands before the host (Cloudflare before Vercel), that address is the
 * proxy's: many people behind one address, and one person behind several. The proxy names the
 * real caller in a header of its own (`cf-connecting-ip`), which anybody who reaches the host
 * directly can write too. So it is believed ONLY when the host heard the request from one of the
 * proxy's own published blocks, given in `proxies` (KUCINO_PROXIES). Without that list nothing a
 * caller can write is believed, every proxy address is one caller, and the counts per caller are
 * kept generous for that reason. Review request, sections 48 and 57.
 */
export function hostedCaller(
  forwarded: string | string[] | undefined,
  named?: string | string[] | undefined,
  proxies: readonly Block[] = [],
): string {
  const last = [forwarded].flat().join(',').split(',').at(-1)
  const heard = callerOf(last)
  if (typeof named !== 'string' || !proxies.length || !within((last ?? '').trim(), proxies)) return heard
  const real = callerOf(named)
  return real === 'unknown' ? heard : real
}
