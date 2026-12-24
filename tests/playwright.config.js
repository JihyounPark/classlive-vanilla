import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: { browserName: 'chromium', baseURL: 'http://localhost:4174/' },
  webServer: {
    command: 'node serve.mjs',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
  },
});
