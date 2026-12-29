import { type KeyObject, verify, X509Certificate } from 'node:crypto'
import { z } from 'zod'
import { StoreError } from '../storage/errors.ts'

/** Not Apple's, or not readable. The answer never says which part was wrong. */
export const forged = () => new StoreError(400, 'shop_forged')

/**
 * SHA-256 of "Apple Root CA - G3", the only root Apple signs App Store transactions under
 * (https://www.apple.com/certificateauthority/). That page could not be opened from the machine
 * this was written on. It was compared instead with the certificate file in a published package
 * (tests/unit/shop-root.test.ts says which, and holds them together). That is a second source
 * and not Apple's word: compare it on Apple's page once before the shop is opened. A wrong value
 * refuses every purchase, it never lets one in.
 */
export const APPLE_ROOTS: readonly string[] = [
  '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179',
]
/** Apple marks its certificates: the one that signs for the App Store, and the one above it. */
const LEAF = Buffer.from('060a2a864886f76364060b01', 'hex')
const MIDDLE = Buffer.from('060a2a864886f76364060201', 'hex')
/** A clock a little ahead of ours is no forgery. */
const AHEAD = 5 * 60_000
const part = /^[A-Za-z0-9_-]+$/

// One algorithm, by name. `none`, a shared secret (HS256) and RSA are not in the list.
const head = z.looseObject({
  alg: z.literal('ES256'),
  x5c: z
    .array(
      z
        .string()
        .regex(/^[A-Za-z0-9+/]+=*$/)
        .max(4000),
    )
    .length(3),
})

function p256(key: KeyObject) {
  return key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1'
}
function during(certificate: X509Certificate, at: number) {
  return certificate.validFromDate.getTime() <= at && at <= certificate.validToDate.getTime()
}
const print = (certificate: X509Certificate) => certificate.fingerprint256.replaceAll(':', '').toLowerCase()

/**
 * The key of the first certificate, if the three lead to a pinned root: each signed by the next,
 * each valid at that time, the last one pinned, and the first two marked by Apple for this work.
 * No certificate is fetched and nobody is asked whether one was withdrawn since.
 */
export function chainKey(x5c: readonly string[], at: number, roots: readonly string[]): KeyObject {
  let chain: X509Certificate[]
  try {
    chain = x5c.map((one) => new X509Certificate(Buffer.from(one, 'base64')))
  } catch {
    throw forged()
  }
  const [leaf, middle, root] = chain
  if (!leaf || !middle || !root || chain.length !== 3) throw forged()
  const good =
    roots.includes(print(root)) &&
    root.verify(root.publicKey) &&
    middle.checkIssued(root) &&
    middle.verify(root.publicKey) &&
    middle.ca &&
    leaf.checkIssued(middle) &&
    leaf.verify(middle.publicKey) &&
    !leaf.ca &&
    chain.every((one) => during(one, at)) &&
    leaf.raw.includes(LEAF) &&
    middle.raw.includes(MIDDLE) &&
    p256(leaf.publicKey)
  if (!good) throw forged()
  return leaf.publicKey
}

function json(text: string): unknown {
  try {
    return JSON.parse(Buffer.from(text, 'base64url').toString('utf8'))
  } catch {
    throw forged()
  }
}

export type Checked<T> = { said: T; signed: number }

/**
 * What a text signed by Apple says, or a refusal. The signature is checked with the key of the
 * first certificate it carries, and those certificates against the pinned root, at the time the
 * text says it was signed: a transaction is still true after Apple has changed its certificate.
 * That time may not lie ahead of `now`.
 */
export function readSigned<T extends z.ZodType<{ signedDate: number }>>(
  text: string,
  schema: T,
  now: number,
  roots: readonly string[] = APPLE_ROOTS,
  longest = 16_000,
): Checked<z.output<T>> {
  const [first = '', second = '', third = '', ...rest] = text.split('.')
  if (rest.length || text.length > longest || ![first, second, third].every((one) => part.test(one)))
    throw forged()
  const header = head.safeParse(json(first))
  if (!header.success) throw forged()
  const said = schema.safeParse(json(second))
  if (!said.success) throw forged()
  const signed = said.data.signedDate
  if (signed > now + AHEAD) throw forged()
  const key = chainKey(header.data.x5c, signed, roots)
  const signature = Buffer.from(third, 'base64url')
  const body = Buffer.from(`${first}.${second}`)
  if (signature.length !== 64 || !verify('sha256', body, { key, dsaEncoding: 'ieee-p1363' }, signature))
    throw forged()
  return { said: said.data, signed }
}
