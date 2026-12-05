import { existsSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { AppError } from '../common/app-error';

function inside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/**
 * Resolves a user-supplied folder under `root`, rejecting traversal and symlink escapes.
 * `mustExist=false` allows a not-yet-created output folder.
 */
export function resolveWithin(
  root: string,
  userPath: string,
  mustExist = true,
): string {
  const rootReal = realpathSync(root);
  const target = resolve(rootReal, userPath);
  if (!inside(rootReal, target)) throw new AppError('INVALID_PATH');
  if (!existsSync(target)) {
    if (mustExist)
      throw new AppError('INVALID_PATH', `Folder not found: ${userPath}`);
    return target;
  }
  const real = realpathSync(target);
  if (!inside(rootReal, real) || !statSync(real).isDirectory())
    throw new AppError('INVALID_PATH');
  return real;
}
