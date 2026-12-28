import { createHmac, generateKeyPairSync, type KeyObject, sign, X509Certificate } from 'node:crypto'
import { APP, PRODUCTS } from '../../packages/contracts/shop.ts'

/**
 * A made-up certificate authority and what it signs, for the tests of the shop. Every key here is
 * made when the tests run and thrown away with them. Nothing is Apple's or Google's, and the
 * pinned root is never touched: the tests name their own.
 */
export const NOW = Date.UTC(2027, 0, 10)
export const DAY = 86_400_000
export const ANA = '11111111-1111-4111-8111-111111111111'
export const BEN = '22222222-2222-4222-8222-222222222222'

function tlv(tag: number, ...parts: Uint8Array[]) {
  const body = Buffer.concat(parts)
  const size = body.length < 128 ? [body.length] : [0x82, body.length >> 8, body.length & 0xff]
  return Buffer.concat([Buffer.from([tag, ...size]), body])
}
const seq = (...parts: Uint8Array[]) => tlv(0x30, ...parts)
function oid(dotted: string) {
  const [first = 0, second = 0, ...rest] = dotted.split('.').map(Number)
  const bytes = [first * 40 + second]
  for (const value of rest) {
    const group = [value & 0x7f]
    for (let left = value >> 7; left > 0; left >>= 7) group.unshift((left & 0x7f) | 0x80)
    bytes.push(...group)
  }
  return tlv(0x06, Buffer.from(bytes))
}
const name = (common: string) => seq(tlv(0x31, seq(oid('2.5.4.3'), tlv(0x0c, Buffer.from(common)))))
const moment = (at: number) =>
  tlv(0x18, Buffer.from(`${new Date(at).toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`))
const ECDSA = seq(oid('1.2.840.10045.4.3.2'))
const extension = (id: string, value: Uint8Array) => seq(oid(id), tlv(0x04, value))
const NOTHING = Buffer.from([0x05, 0x00])

type Asked = {
  subject: string
  issuer: string
  key: KeyObject
  by: KeyObject
  ca: boolean
  marks?: string[]
  from?: number
  to?: number
}
/** One X.509 certificate, written out by hand: Node reads certificates and cannot make them. */
function certificate(asked: Asked) {
  const { subject, issuer, key, by, ca, marks = [], from = NOW - 400 * DAY, to = NOW + 400 * DAY } = asked
  const extensions = [
    extension('2.5.29.19', seq(...(ca ? [tlv(0x01, Buffer.from([0xff]))] : []))),
    ...marks.map((mark) => extension(mark, NOTHING)),
  ]
  const body = seq(
    tlv(0xa0, tlv(0x02, Buffer.from([2]))),
    tlv(0x02, Buffer.from([1 + Math.floor(Math.random() * 100)])),
    ECDSA,
    name(issuer),
    seq(moment(from), moment(to)),
    name(subject),
    key.export({ type: 'spki', format: 'der' }),
    tlv(0xa3, seq(...extensions)),
  )
  const der = seq(body, ECDSA, tlv(0x03, Buffer.from([0]), sign('sha256', body, by)))
  return der.toString('base64')
}
const pair = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const LEAF = '1.2.840.113635.100.6.11.1'
const MIDDLE = '1.2.840.113635.100.6.2.1'

export type ChainAsked = {
  leafCa?: boolean
  leafMark?: boolean
  middleMark?: boolean
  leafFrom?: number
  leafTo?: number
}
/** A root, the certificate under it and the one that signs, with the marks Apple puts on its own. */
export function authority(asked: ChainAsked = {}) {
  const [root, middle, leaf] = [pair(), pair(), pair()]
  const x5c = [
    certificate({
      subject: 'Test signer',
      issuer: 'Test middle',
      key: leaf.publicKey,
      by: middle.privateKey,
      ca: asked.leafCa === true,
      marks: asked.leafMark === false ? [] : [LEAF],
      from: asked.leafFrom,
      to: asked.leafTo,
    }),
    certificate({
      subject: 'Test middle',
      issuer: 'Test root',
      key: middle.publicKey,
      by: root.privateKey,
      ca: true,
      marks: asked.middleMark === false ? [] : [MIDDLE],
    }),
    certificate({
      subject: 'Test root',
      issuer: 'Test root',
      key: root.publicKey,
      by: root.privateKey,
      ca: true,
    }),
  ]
  const [, , last = ''] = x5c
  const print = new X509Certificate(Buffer.from(last, 'base64')).fingerprint256
    .replaceAll(':', '')
    .toLowerCase()
  return { x5c, key: leaf.privateKey, open: leaf.publicKey, roots: [print] }
}
export type Authority = ReturnType<typeof authority>

const text = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
type How = { alg?: string; x5c?: string[]; key?: KeyObject; secret?: Uint8Array }
/** A compact signed text. `alg`, the certificates and the key can each be made wrong. */
export function signedBy(maker: Authority, payload: object, how: How = {}) {
  const alg = how.alg ?? 'ES256'
  const body = `${text({ alg, x5c: how.x5c ?? maker.x5c })}.${text(payload)}`
  if (alg === 'none') return `${body}.`
  if (alg === 'HS256')
    return `${body}.${createHmac('sha256', how.secret ?? Buffer.alloc(32))
      .update(body)
      .digest('base64url')}`
  const signature = sign('sha256', Buffer.from(body), {
    key: how.key ?? maker.key,
    dsaEncoding: 'ieee-p1363',
  })
  return `${body}.${signature.toString('base64url')}`
}

/** A transaction as Apple's server describes one, with fields nobody here reads left in. */
export function transaction(more: Record<string, unknown> = {}) {
  return {
    transactionId: '2000000000000077',
    originalTransactionId: '2000000000000001',
    bundleId: APP,
    productId: PRODUCTS.monthly,
    type: 'Auto-Renewable Subscription',
    environment: 'Production',
    purchaseDate: NOW - DAY,
    expiresDate: NOW + 29 * DAY,
    signedDate: NOW - 1000,
    appAccountToken: ANA,
    inAppOwnershipType: 'PURCHASED',
    storefront: 'PHL',
    ...more,
  }
}
/** A notification of version 2 around one transaction. */
export function notice(
  maker: Authority,
  more: Record<string, unknown> = {},
  inside: Record<string, unknown> = {},
) {
  const info = transaction(inside)
  return signedBy(maker, {
    notificationType: 'DID_RENEW',
    notificationUUID: '33333333-3333-4333-8333-333333333333',
    version: '2.0',
    signedDate: info.signedDate,
    data: {
      bundleId: APP,
      appAppleId: 6700000001,
      environment: info.environment,
      signedTransactionInfo: signedBy(maker, info),
    },
    ...more,
  })
}
