import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const API = 'http://localhost:3333/api';
export const REPO_ROOT = resolve(__dirname, '../../../../..');

export function billFile(relPath: string): Buffer {
  return readFileSync(resolve(REPO_ROOT, relPath));
}

export async function upload(
  data: Buffer,
  name: string,
  type: string,
): Promise<Response> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(data)], { type }), name);
  return fetch(`${API}/bills`, { method: 'POST', body: form });
}

export async function json<T = any>(res: Response): Promise<T> {
  return (await res.json()) as T;
}
