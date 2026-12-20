import { defineConfig, devices } from '@playwright/test';

const BASE = process.env.BASE_PATH ?? '/civil-engineering';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/output',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:4321${BASE}/`,
    trace: 'off',
    // Set PW_CHROMIUM_PATH to use a preinstalled Chromium instead of Playwright's own download.
    ...(process.env.PW_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } : {}),
  },
  projects: [
    { name: 'mobile-375', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, deviceScaleFactor: 1 } },
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: 'npx astro preview --port 4321 --ignore-lock',
    url: `http://localhost:4321${BASE}/`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
