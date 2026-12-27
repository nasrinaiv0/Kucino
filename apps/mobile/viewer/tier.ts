import type { Tier } from '../../../packages/contracts/scene.ts'
import { wasSlow } from '../shell/pace.ts'

export type Device = {
  /** In gigabytes. Safari and Firefox do not tell. */
  memory: number | undefined
  cores: number
  saving: boolean
  slow: boolean
}
/**
 * How much detail a device should load and draw. Safari says "4 cores" on every iPhone, however
 * fast, so cores count only where the browser also tells the memory. A phone that was seen to
 * stutter gets the light model whatever it says of itself.
 */
export function tierOf({ memory, cores, saving, slow }: Device): Tier {
  if (saving || slow) return 'lite'
  if (memory === undefined) return 'full'
  return memory <= 4 || cores <= 4 ? 'lite' : 'full'
}
export function quality(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData: boolean } }
  const forced = new URLSearchParams(location.search).get('quality')
  if (forced === 'lite' || forced === 'full') return forced
  return tierOf({
    memory: nav.deviceMemory,
    cores: navigator.hardwareConcurrency,
    saving: nav.connection?.saveData ?? false,
    slow: wasSlow(),
  })
}
