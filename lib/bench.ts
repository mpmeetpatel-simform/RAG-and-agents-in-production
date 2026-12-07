// Measure the same way every time (chapter 8): warm up, repeat, report p50 and p95, write BENCHMARKS.md.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type Stats = { runs: number; p50: number; p95: number; mean: number; min: number; max: number };

export function stats(ms: number[]): Stats {
  const s = [...ms].sort((a, b) => a - b), at = (q: number) => s[Math.min(s.length - 1, Math.floor(s.length * q))]!;
  return { runs: s.length, p50: at(0.5), p95: at(0.95), mean: s.reduce((a, b) => a + b, 0) / s.length, min: s[0]!, max: s.at(-1)! };
}

/** Run `fn` a few times to warm up, then `runs` times for real. */
export async function bench(fn: (i: number) => Promise<unknown>, opts: { runs?: number; warmup?: number } = {}): Promise<Stats> {
  for (let i = 0; i < (opts.warmup ?? 3); i++) await fn(i);
  const ms: number[] = [];
  for (let i = 0; i < (opts.runs ?? 30); i++) { const t = performance.now(); await fn(i); ms.push(performance.now() - t); }
  return stats(ms);
}

export const fmt = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms.toFixed(ms < 10 ? 1 : 0)} ms`);

/** Add one row to BENCHMARKS.md (running the same thing again replaces its row). */
export async function addToBenchmarks(module: string, what: string, setup: string, s: Stats) {
  const file = join(import.meta.dirname, '..', 'BENCHMARKS.md');
  let text = existsSync(file) ? await readFile(file, 'utf8')
    : '# Benchmarks\n\nSame measurement, every change. Written by `lib/bench.ts`.\n\n| Date | Chapter | What | Setup | p50 | p95 | Runs |\n|---|---|---|---|---|---|---|\n';
  const key = `${module} | ${what} | ${setup}`;
  const row = `| ${new Date().toISOString().slice(0, 16).replace('T', ' ')} | ${key} | ${fmt(s.p50)} | ${fmt(s.p95)} | ${s.runs} |`;
  text = text.split('\n').filter(l => l.split(' | ').slice(1, 4).join(' | ') !== key).join('\n').trimEnd() + `\n${row}\n`;
  await writeFile(file, text);
}
