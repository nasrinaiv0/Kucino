// No visitor attributes, country lists or location services enter the demo policy.
export const demoAvailability = Object.freeze({
  audience: 'worldwide',
  requiresCountry: false,
  usesLocation: false,
  infersCulture: false,
  productionEnabled: false,
} as const)

const common = ['local-law', 'privacy', 'cross-border-law', 'language', 'accessibility', 'security'] as const
const channelReview = { web: 'web-distribution', ios: 'apple-review', android: 'google-play-review' } as const
const supplements = {
  FR: 'french-language-and-trackers',
  IT: 'italian-language-and-trackers',
  PH: 'philippine-data-and-food-law',
} as const
const editionChecks = ['culinary-provenance', 'food-safety', 'content-rights'] as const

type Channel = keyof typeof channelReview
export type MarketTarget = {
  market: string
  channel: Channel
  buildSha256: string
  editions: readonly string[]
}

type Requirement = {
  area:
    | (typeof common)[number]
    | (typeof channelReview)[Channel]
    | (typeof supplements)[keyof typeof supplements]
    | (typeof editionChecks)[number]
  edition?: string
}

export type ReviewEvidence = Omit<MarketTarget, 'editions'> &
  Requirement & {
    decision: 'signed' | 'withdrawn'
    evidenceSha256: string
    humanSignoffId: string
    reviewedAt: number
    expiresAt: number
  }

const digest = /^[0-9a-f]{64}$/
const signedRecord = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const editionId = /^[a-z][a-z0-9_]{0,47}@[a-zA-Z0-9._-]{1,80}$/
function validTime(ms: number) {
  return Number.isSafeInteger(ms) && ms >= 0 && ms <= 8_640_000_000_000_000
}

// The market is an operator-selected release target. Counsel verifies the
// actual jurisdiction, storefront and applicable rules in the local-law review.
function requirements(target: MarketTarget): Requirement[] {
  const { market, channel, buildSha256, editions } = target
  if (
    typeof market !== 'string' ||
    !/^[A-Z]{2}$/.test(market) ||
    typeof channel !== 'string' ||
    !Object.hasOwn(channelReview, channel) ||
    typeof buildSha256 !== 'string' ||
    !digest.test(buildSha256) ||
    !Array.isArray(editions) ||
    editions.length === 0 ||
    new Set(editions).size !== editions.length ||
    Array.from(editions).some((id) => typeof id !== 'string' || !editionId.test(id))
  ) {
    throw new RangeError('Expected a specific market, channel, build and unique editions')
  }
  const checks: Requirement[] = common.map((area) => ({ area }))
  checks.push({ area: channelReview[channel] })
  const local = supplements[market as keyof typeof supplements]
  if (local) checks.push({ area: local })
  for (const edition of editions) {
    for (const area of editionChecks) checks.push({ area, edition })
  }
  return checks
}

// Check references to signed records held outside this repository. This pure
// function cannot verify their contents, grant permission or change distribution.
export function reviewMarket(
  target: MarketTarget,
  evidence: readonly ReviewEvidence[] = [],
  nowMs = Date.now(),
) {
  if (!validTime(nowMs)) throw new RangeError('Invalid review time')
  const checks = requirements(target)
  const scoped = evidence.filter(
    (row) =>
      row.market === target.market &&
      row.channel === target.channel &&
      row.buildSha256 === target.buildSha256,
  )
  const missing = checks.filter(({ area, edition }) => {
    const records = scoped.filter((row) => row.area === area && row.edition === edition)
    const [record] = records
    return (
      records.length !== 1 ||
      !record ||
      record.decision !== 'signed' ||
      typeof record.evidenceSha256 !== 'string' ||
      !digest.test(record.evidenceSha256) ||
      typeof record.humanSignoffId !== 'string' ||
      !signedRecord.test(record.humanSignoffId) ||
      !validTime(record.reviewedAt) ||
      !validTime(record.expiresAt) ||
      record.reviewedAt > nowMs ||
      record.expiresAt <= nowMs
    )
  })
  return {
    status: missing.length ? 'blocked' : 'awaiting-human-review',
    missing,
    productionEnabled: false,
  } as const
}
