import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// This password belongs only to the disposable local test database.
process.env.E2E_ADMIN_PASSWORD ||= randomBytes(24).toString('base64url');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:8795',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node scripts/e2e-server.mjs',
    url: 'http://127.0.0.1:8795/market/api/navigation/catalog',
    reuseExistingServer: false,
    timeout: 90_000,
    env: { E2E_ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD },
  },
});
