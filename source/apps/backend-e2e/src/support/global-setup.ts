import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { waitForPortOpen } from '@nx/node/utils';

/* eslint-disable no-var */
declare global {
  var __BACKEND__: ReturnType<typeof spawn> | undefined;
}

export const E2E_PORT = 3333;

module.exports = async function () {
  const workspaceRoot = resolve(__dirname, '../../../..');
  globalThis.__BACKEND__ = spawn(process.execPath, ['dist/apps/backend/main.js'], {
    cwd: workspaceRoot,
    env: {
      ...process.env,
      AI_MODE: 'fake',
      PORT: String(E2E_PORT),
      BATCH_ROOT: '..',
      MAX_UPLOAD_MB: '10',
      SESSION_TTL_MIN: '1',
    },
    stdio: 'inherit',
  });
  await waitForPortOpen(E2E_PORT, { host: 'localhost' });
};
