import { defineConfig } from '@playwright/test'
const port = Number(process.env.TEST_PORT || 34107)
const baseURL = 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 120000,
  expect: { timeout: 6000 },
  reporter: 'list',
  use: {
    actionTimeout: 8000,
    baseURL,
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm start',
    env: {
      CREATE_LIMIT: '20',
      JOIN_LIMIT: '50',
      HOST: '127.0.0.1',
      PORT: String(port),
      ALLOWED_ORIGIN: baseURL,
    },
    url: baseURL + '/healthz',
    reuseExistingServer: false,
  },
})
