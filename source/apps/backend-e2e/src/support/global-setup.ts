import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { waitForPortOpen } from '@nx/node/utils';

/* eslint-disable no-var */
declare global {
  var __BACKEND__: ReturnType<typeof spawn>[] | undefined;
}

export const E2E_PORT = 3333;
export const E2E_UNCONFIGURED_PORT = 3334;

module.exports = async function () {
  const workspaceRoot = resolve(__dirname, '../../../..');
  const start = (port: number, env: Record<string, string>) =>
    spawn(process.execPath, ['dist/apps/backend/main.js'], {
      cwd: workspaceRoot,
      env: {
        ...process.env,
        PORT: String(port),
        BATCH_ROOT: '..',
        MAX_UPLOAD_MB: '10',
        ...env,
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  globalThis.__BACKEND__ = [
    start(E2E_PORT, { AI_MODE: 'fake' }),
    // A server without any API key, to check the "not configured" path.
    start(E2E_UNCONFIGURED_PORT, {
      AI_MODE: 'real',
      MODEL_PROVIDER: 'anthropic',
      EXTRACTION_MODEL: 'claude-haiku-4-5',
      ANSWER_MODEL: 'claude-haiku-4-5',
      ANTHROPIC_API_KEY: '',
    }),
  ];
  await waitForPortOpen(E2E_PORT, { host: 'localhost' });
  await waitForPortOpen(E2E_UNCONFIGURED_PORT, { host: 'localhost' });
};
