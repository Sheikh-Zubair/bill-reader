import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';

const isCI = !!process.env['CI'];
const API_PORT = 3100;
const WEB_PORT = 4300;

/**
 * Browser journeys against the real backend in fake-AI mode (no API key needed)
 * and the Vite app proxying /api to it.
 */
export default defineConfig({
  ...nxE2EPreset(import.meta.dirname, { testDir: './src' }),
  // Never auto-open the HTML report: it starts a server that blocks CI and agents.
  reporter: [
    ['list'],
    [
      'html',
      {
        open: 'never',
        outputFolder:
          '../../dist/.playwright/apps/frontend-e2e/playwright-report',
      },
    ],
  ],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'node dist/apps/backend/main.js',
      url: `http://localhost:${API_PORT}/api/health`,
      cwd: workspaceRoot,
      reuseExistingServer: !isCI,
      env: {
        AI_MODE: 'fake',
        PORT: String(API_PORT),
        BATCH_ROOT: '..',
        CORS_ORIGINS: `http://localhost:${WEB_PORT}`,
      },
    },
    {
      command: `npx vite --config apps/frontend/vite.config.mts --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      cwd: workspaceRoot,
      reuseExistingServer: !isCI,
      env: { API_URL: `http://localhost:${API_PORT}` },
    },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
