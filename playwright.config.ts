import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

dotenv.config({ path: path.resolve(__dirname, '.env'), quiet: true })
dotenv.config({ path: path.resolve(__dirname, '.env.test'), quiet: true })

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:5210'

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Each worker runs MapLibre with software WebGL and the routing WASM; more than a few at once
  // starve each other, and the map then takes longer to load than a test waits.
  workers: process.env.CI ? 1 : 3,
  reporter: [['html'], ['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: process.env.PLAYWRIGHT_WEB_SERVER ?? 'bun run dev',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
