// ③ Take the order, answer at once
// The new upload only writes one job per file, so Noor's page answers in moments. Workers do the work after,
// and her page can ask “how far?” whenever it likes. Upload the same files twice: still 3,000 jobs.
// The work is pretend (10 ms a file) so the run is short; step 8 does the real thing.
//
// Needs: Redis, started on the app's Setup page.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { LARGE, noorsUpload } from '../../data/make-legal.ts';
import { makeQueue, makeWorker } from '../../lib/queue.ts';
import { CH5 } from '../../lib/space.ts';

const NAME = 'upload-demo'; // in Redis: ch05:upload-demo:… (chapter 5's own keys)
const queue = makeQueue<{ file: string }>(NAME, CH5.id);
await queue.obliterate({ force: true });

// Each job carries the file's name and a fingerprint of its bytes. While a job for the same name and bytes is still
// waiting or running, adding it again does nothing (BullMQ's deduplication).
const files = await noorsUpload();
const jobs = await Promise.all(files.map(async f => {
  const file = relative(LARGE, f), bytes = createHash('sha1').update(await readFile(f)).digest('hex').slice(0, 10);
  return { name: 'upload', data: { file }, opts: { deduplication: { id: `${file}@${bytes}` } } }; // e.g. simform/legal/contract-0001.html@3fa2b1c09d
}));

const started = performance.now();
await queue.addBulk(jobs);
const ms = performance.now() - started;
console.log(`The upload: ${jobs.length.toLocaleString('en')} jobs written to Redis in ${ms.toFixed(0)} ms. Noor's page answers: “${jobs.length.toLocaleString('en')} files received.”`);
await queue.addBulk(jobs); // Noor, unsure, uploads the same files again
console.log(`She uploads them again: still ${(await queue.getJobCounts('waiting')).waiting.toLocaleString('en')} jobs waiting. Same name and bytes, still waiting: ignored.\n`);

// The workers: one program, 8 jobs at a time.
const worker = makeWorker<{ file: string }>(NAME, async () => { await sleep(10); }, { prefix: CH5.id, concurrency: 8 }); // pretend: read → cut → embed → store
const t0 = performance.now();
for (;;) {
  const c = await queue.getJobCounts('waiting', 'active', 'completed', 'failed');
  const bar = '█'.repeat(Math.round((c.completed! / jobs.length) * 30)).padEnd(30, '░');
  console.log(`  ${((performance.now() - t0) / 1000).toFixed(1).padStart(4)} s  ${bar}  ${String(c.completed).padStart(5)} done · ${c.active} running · ${String(c.waiting).padStart(5)} waiting · ${c.failed} failed`);
  if (c.completed! + c.failed! === jobs.length) break;
  await sleep(500);
}
await worker.close();
console.log('\nThat is Noor\'s progress bar: four numbers from Redis, read by anyone, from any program.');
await queue.close();
process.exit(0);
