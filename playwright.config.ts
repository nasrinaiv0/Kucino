import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const baseURL = process.env.KUCINO_URL ?? 'http://127.0.0.1:4173'
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) throw new Error('Use isolated loopback for tests')
const chromium = process.env.CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 65000,
  expect: { timeout: 12500 },
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  outputDir: 'artifacts/playwright',
  reporter: [['list'], ['json', { outputFile: 'artifacts/e2e.json' }]],
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    // Every test starts as a device that has seen the welcome and answered the first questions,
    // so none has to get past them. tests/e2e/intro.spec.ts and ask.spec.ts clear this to meet them.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: baseURL,
          localStorage: [
            { name: 'kucino-intro-seen', value: '1' },
            { name: 'kucino-diet', value: '{"eat":"any","countries":[]}' },
            // Without a graphics chip every phone here would be found too slow for the glass (shell/pace.ts).
            { name: 'kucino-ui-glass', value: 'kit' },
          ],
        },
      ],
    },
    deviceScaleFactor: 1,
    hasTouch: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: {
          executablePath: chromium,
          args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        },
      },
    },
    { name: 'webkit', use: { browserName: 'webkit', launchOptions: { executablePath: process.env.WEBKIT } } },
  ],
  webServer: {
    command: 'node apps/api/server.ts',
    url: `${baseURL}/v1/recipes`,
    reuseExistingServer: !!process.env.KUCINO_URL,
    env: { PORT: new URL(baseURL).port, KUCINO_TEST: '1' },
  },
})
