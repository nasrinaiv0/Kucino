import { cp, rm } from 'node:fs/promises'
import { build, type Plugin } from 'esbuild'

/** zod brings its messages in fifty languages, more than all of this page. Nobody reads them here. */
const oneTongue: Plugin = {
  name: 'one-tongue',
  setup: ({ onLoad }) =>
    onLoad({ filter: /zod\/v4\/locales\/index\.js$/ }, () => ({
      contents: "export { default as en } from './en.js'",
      loader: 'js',
    })),
}

/**
 * The owner site, apart from the app: three plain files in a folder of their own. They are not
 * among the app's files, so neither in its offline cache nor on the web host's shelves. Only the
 * server hands them out, never kept, and only where a project is named (apps/api/owner).
 */
export async function ownerSite(dest = 'build/owner') {
  await rm(dest, { recursive: true, force: true })
  await build({
    entryPoints: [
      { in: 'apps/owner/main.ts', out: 'owner' },
      { in: 'apps/owner/owner.css', out: 'owner' },
    ],
    plugins: [oneTongue],
    bundle: true,
    outdir: dest,
    format: 'esm',
    platform: 'browser',
    target: ['ios17', 'chrome120', 'safari17'],
    minify: true,
    legalComments: 'inline',
  })
  await cp('apps/owner/index.html', `${dest}/index.html`)
}
if (import.meta.main) await ownerSite()
