import { defineConfig } from '@playwright/test'

// E2E runs against the web build (vite preview). Electron E2E can be added later
// with Playwright's _electron launcher.
export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://localhost:4174', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npm run build:web && npx vite preview --config vite.web.config.ts --port 4174',
    port: 4174,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
