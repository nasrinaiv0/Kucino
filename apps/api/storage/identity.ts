import { StoreError } from './errors.ts'

export function checkOwner(owner: string) {
  if (typeof owner !== 'string' || !owner.trim() || owner.length > 256 || /[\p{Cc}\p{Cs}]/u.test(owner)) {
    throw new StoreError(401, 'unauthorized')
  }
}

export function isUuid(value: string) {
  return typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
}
