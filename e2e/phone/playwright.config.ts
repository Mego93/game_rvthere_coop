import { defineConfig } from '@playwright/test';

// The phone check: npx playwright test -c e2e/phone (build the client first: npm run build).
// PHONE_CHROMIUM names a browser binary for machines whose Chromium is not the one this Playwright downloads.
const port = Number(process.env.PHONE_PORT ?? 3101);
const executablePath = process.env.PHONE_CHROMIUM;

export default defineConfig({
  testDir: '.',
  testMatch: '*.phone.ts',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  workers: 2,
  reporter: 'list',
  outputDir: '../../test-results/phone',
  use: { baseURL: `http://localhost:${port}`, browserName: 'chromium', trace: 'off', launchOptions: executablePath ? { executablePath } : {} },
  webServer: { command: 'npx tsx server.ts', env: { PORT: String(port) }, url: `http://localhost:${port}/`, reuseExistingServer: true, timeout: 60_000 },
});
