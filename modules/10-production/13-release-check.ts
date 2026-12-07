// The release check
// Before any change ships: answer key, speed and tests must all pass. Then the whole journey on one scoreboard.
// @manual Takes a few minutes: answer key, speed and tests.
import { spawnSync } from 'bun';
import { join } from 'node:path';
import { addToScoreboard, evaluate } from '../../lib/eval.ts';
import { search } from '../../lib/search.ts';

const LIMITS = { recall5: 0.95, hit1: 0.85, p95ms: 1500 }; // agreed with Acme: below these, the change doesn't ship
const ROOT = join(import.meta.dir, '..', '..');

console.log('1. Answer key (hybrid + reranker, as the app runs it)…');
const run = await evaluate(q => search(q.q, 'rerank', { k: 10, tenant: q.tenant }), { quiet: true });
const m = run.metrics;
await addToScoreboard('10', `Release check: hybrid + reranker + headers (${m.questions} q)`, m);

console.log('2. Tests…');
const tests = spawnSync(['bun', 'test'], { cwd: ROOT, stdout: 'pipe', stderr: 'pipe' });
const summary = `${tests.stdout}${tests.stderr}`.match(/(\d+) pass[\s\S]*?(\d+) fail/);

const checks = [
  [`recall@5 ${m.recall5.toFixed(2)} ≥ ${LIMITS.recall5}`, m.recall5 >= LIMITS.recall5],
  [`hit@1    ${m.hit1.toFixed(2)} ≥ ${LIMITS.hit1}`, m.hit1 >= LIMITS.hit1],
  [`p95      ${Math.round(m.p95ms)} ms ≤ ${LIMITS.p95ms} ms`, m.p95ms <= LIMITS.p95ms],
  [`tests    ${summary ? `${summary[1]} pass, ${summary[2]} fail` : 'did not run'}`, tests.exitCode === 0],
] as const;
console.log();
for (const [label, ok] of checks) console.log(`  ${ok ? '✓' : '✗'} ${label}`);
const pass = checks.every(([, ok]) => ok);
console.log(`\n${pass ? 'PASS: this setup may ship.' : 'FAIL: fix the ✗ lines before shipping.'}`);

// The journey: the best recall@5 each chapter reached.
const rows = (await Bun.file(join(ROOT, 'SCOREBOARD.md')).text()).split('\n').filter(l => /^\| \d{4}-/.test(l))
  .map(l => l.split('|').slice(1, -1).map(c => c.trim())).map(([, module, setup, recall5, hit1]) => ({ module: module!, setup: setup!, recall5: Number(recall5), hit1: Number(hit1) }));
const best = new Map<string, (typeof rows)[number]>();
for (const r of rows) if (!best.has(r.module) || r.recall5 > best.get(r.module)!.recall5) best.set(r.module, r);
console.log('\nThe journey (best recall@5 per chapter, from SCOREBOARD.md):');
for (const r of [...best.values()].sort((a, b) => Number(a.module) - Number(b.module)))
  console.log(`  ${r.module.padStart(2)}  ${'█'.repeat(Math.round(r.recall5 * 30)).padEnd(30, '·')}  ${r.recall5.toFixed(2)}  ${r.setup}`);
process.exit(pass ? 0 : 1);
