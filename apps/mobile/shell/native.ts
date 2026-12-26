/** The iPhone app's message handlers, read without trusting that any of them is there. */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** A way to send to one named handler of the iPhone app, or nothing outside that app. */
export function handler(name: string): ((message: unknown) => void) | null {
  const kit: unknown = Reflect.get(window, 'webkit')
  const all = isRecord(kit) ? kit.messageHandlers : null
  const one = isRecord(all) ? all[name] : null
  if (!isRecord(one)) return null
  const post = one.postMessage
  if (typeof post !== 'function') return null
  return (message) => void Reflect.apply(post, one, [message])
}
