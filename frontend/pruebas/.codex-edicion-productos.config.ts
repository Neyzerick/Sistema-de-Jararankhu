import { defineConfig } from '@playwright/test';
import base from './configuracion-flujos';

const url = 'http://127.0.0.1:3209';

export default defineConfig({
  ...base,
  timeout: 90000,
  expect: { timeout: 15000 },
  use: { ...base.use, baseURL: url },
  webServer: {
    command: 'npm run start -- --hostname 127.0.0.1 --port 3209',
    cwd: '..',
    url: `${url}/login`,
    timeout: 45000,
  },
});
