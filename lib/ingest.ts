// Where Simform's files are, which ones the course reads, and each file's fingerprint (chapter 3; chapter 4 skips unchanged files with it).
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { SUPPORTED } from './parse.ts';

export const DOCS = join(import.meta.dirname, '..', 'data', 'docs');

/** Every supported file under a folder. */
export async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries.filter(e => e.isFile() && SUPPORTED.includes(extname(e.name))).map(e => join(e.parentPath, e.name)).sort();
}

/** A fingerprint of the file's bytes. Same bytes = same hash, so unchanged files can be skipped. */
export const fileHash = async (path: string) => createHash('sha256').update(await readFile(path)).digest('hex');
