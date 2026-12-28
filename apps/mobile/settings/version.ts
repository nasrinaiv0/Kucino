/**
 * The version people see in the stores and the commit this copy of the app was built from. Both
 * are written in by the build (tools/release.ts), so the row can never show a number typed by hand.
 */
declare const __RELEASE__: { version: string; build: string }
export const release = typeof __RELEASE__ === 'undefined' ? { version: '', build: '' } : __RELEASE__

/** "1.0.0 (40a6e25)". Without a known commit only the version, and without either nothing. */
export const versionText = ({ version, build } = release) => (build ? `${version} (${build})` : version)
/** The same with the app's name, as it is copied and as the copy of a person's data states it. */
export const releaseText = () => `Kucino ${versionText()}`.trim()
