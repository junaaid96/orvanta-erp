import { defineConfig, devices } from '@playwright/test';

/**
 * Browser-driven end-to-end tests. Expects the backend on :8080 (demo data seeded) and `ng serve` on :4200.
 * Run from the repo root: `cd e2e && npm test`.
 */
export default defineConfig({
  testDir: './tests',
  // README screenshots are a separate run: `npm run screenshots`.
  testIgnore: process.env['SCREENSHOTS'] ? [] : ['**/screenshots.spec.ts'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
});
