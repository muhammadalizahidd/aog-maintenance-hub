import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

// The story resets its data, so it has its own server. The other files share one, so each test uses its own records. Two workers keep memory use low enough for a laptop.
const server = (port: number) => ({ command: 'node --import tsx apps/api/src/server.ts', url: `http://127.0.0.1:${port}/api/v1/health`, timeout: 60_000, env: { PORT: String(port), DATA_DIR: mkdtempSync(path.join(tmpdir(), 'mp-e2e-')), DATABASE_DRIVER: 'pglite', PGLITE_DIR: '' } });
export default defineConfig({
  testDir: 'e2e', workers: 2, timeout: 120_000, expect: { timeout: 15_000 }, reporter: 'list',
  use: { channel: 'chrome', viewport: { width: 1366, height: 650 }, actionTimeout: 15_000, screenshot: 'only-on-failure' },
  projects: [
    { name: 'story', testMatch: 'story.spec.ts', use: { baseURL: 'http://127.0.0.1:4201' } },
    { name: 'forms', testMatch: 'forms.spec.ts', use: { baseURL: 'http://127.0.0.1:4202' }, fullyParallel: true },
    { name: 'crud', testMatch: 'crud.spec.ts', use: { baseURL: 'http://127.0.0.1:4202' }, fullyParallel: true },
    { name: 'phone', testMatch: 'phone.spec.ts', use: { baseURL: 'http://127.0.0.1:4202', viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }, fullyParallel: true },
    { name: 'mobile', testMatch: 'mobile.spec.ts', use: { baseURL: 'http://127.0.0.1:4202' }, fullyParallel: true },
    { name: 'screens', testMatch: 'screens.spec.ts', use: { baseURL: 'http://127.0.0.1:4202' }, fullyParallel: true },
    { name: 'themes', testMatch: 'themes.spec.ts', use: { baseURL: 'http://127.0.0.1:4202' }, fullyParallel: true },
  ],
  webServer: [4201, 4202].map(server),
});
