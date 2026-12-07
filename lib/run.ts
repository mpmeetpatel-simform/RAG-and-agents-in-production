// Run another script, or the tests, as a child process: the same Node, the same folder, the same environment.
import { spawn, spawnSync, type SpawnOptions, type SpawnSyncOptions } from 'node:child_process';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '..');
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');

/** Run a .ts file and wait for it. What it prints goes to this terminal. */
export const runScript = (file: string, args: string[] = [], opts: SpawnSyncOptions = {}) =>
  spawnSync(process.execPath, [file, ...args], { cwd: ROOT, stdio: 'inherit', ...opts });

/** Start a .ts file and keep going (it runs alongside this one). */
export const startScript = (file: string, args: string[] = [], opts: SpawnOptions = {}) =>
  spawn(process.execPath, [file, ...args], { cwd: ROOT, ...opts });

/** Run the tests (all of them, or the files and folders given) with Vitest, and wait. */
export const runTests = (args: string[] = [], opts: SpawnSyncOptions = {}) =>
  spawnSync(process.execPath, [VITEST, 'run', ...args], { cwd: ROOT, stdio: 'inherit', ...opts, env: { ...process.env, NO_COLOR: '1', ...opts.env } });
