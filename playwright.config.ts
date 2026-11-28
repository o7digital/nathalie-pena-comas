import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir: './tests', fullyParallel: true, workers: 2,
 use: { baseURL: process.env.TEST_BASE_URL || 'http://localhost:4322', headless: true, browserName: process.env.PLAYWRIGHT_BROWSER === 'firefox' ? 'firefox' : 'chromium', launchOptions: process.env.PLAYWRIGHT_BROWSER === 'firefox' ? {} : { channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' },
  // Functional tests use an essential-only returning visitor; consent tests override this.
  storageState:{cookies:[],origins:[{origin:new URL(process.env.TEST_BASE_URL||'http://localhost:4322').origin,localStorage:[{name:'npc-consent-v1',value:JSON.stringify({analytics:false,marketing:false,time:Date.now()})}]}]},
 },
 webServer: process.env.TEST_BASE_URL ? undefined : { command: 'npm run preview -- --port 4322', url: 'http://localhost:4322/es/', reuseExistingServer: true },
});
