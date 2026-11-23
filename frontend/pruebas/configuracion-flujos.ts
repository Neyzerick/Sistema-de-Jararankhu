import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3187';

export default defineConfig({
  testDir: '.',
  testMatch: 'flujo-*.spec.ts',
  workers: 1,
  use: { baseURL, channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'escritorio', use: { viewport: { width: 1366, height: 900 } } },
    { name: 'movil', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm run build -- --webpack && npm run start -- --hostname 127.0.0.1 --port 3187',
    cwd: '..',
    url: baseURL + '/login',
    timeout: 120_000,
  },
});
