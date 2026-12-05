import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveWithin } from './path-guard';

describe('resolveWithin', () => {
  const root = mkdtempSync(join(tmpdir(), 'root-'));
  const outside = mkdtempSync(join(tmpdir(), 'outside-'));
  mkdirSync(join(root, 'docs', 'test', 'bills'), { recursive: true });
  writeFileSync(join(root, 'file.txt'), 'x');

  it('resolves folders inside the root', () => {
    expect(resolveWithin(root, 'docs/test/bills')).toMatch(/bills$/);
    expect(resolveWithin(root, 'output', false)).toMatch(/output$/);
  });

  it.each(['../', '../../etc', 'docs/../../x', outside])('rejects %s', (p) => {
    expect(() => resolveWithin(root, p)).toThrow(
      expect.objectContaining({ code: 'INVALID_PATH' }),
    );
  });

  it('rejects missing folders and files', () => {
    expect(() => resolveWithin(root, 'nope')).toThrow(
      expect.objectContaining({ code: 'INVALID_PATH' }),
    );
    expect(() => resolveWithin(root, 'file.txt')).toThrow(
      expect.objectContaining({ code: 'INVALID_PATH' }),
    );
  });

  it('rejects symlinks that escape the root', () => {
    try {
      symlinkSync(outside, join(root, 'link'), 'junction');
    } catch {
      return; // symlinks not permitted on this machine
    }
    expect(() => resolveWithin(root, 'link')).toThrow(
      expect.objectContaining({ code: 'INVALID_PATH' }),
    );
  });
});
