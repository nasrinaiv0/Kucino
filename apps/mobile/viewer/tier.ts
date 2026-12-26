import type { Tier } from '../../../packages/contracts/scene.ts'

/** How much detail this device should load and draw. */
export function quality(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData: boolean } }
  const forced = new URLSearchParams(location.search).get('quality')
  if (forced === 'lite' || forced === 'full') return forced
  return nav.connection?.saveData || (nav.deviceMemory ?? 6) <= 4 || navigator.hardwareConcurrency <= 4
    ? 'lite'
    : 'full'
}
