// ⑥ When a file fails
// Eight of Noor's files, read for real. One is a broken PDF; for another, the embedder is busy the first time (a 503).
// First the v1 loop: the first error stops everything. Then the queue: retries, and a failed list with the reason.
// The embedder is pretend here (it says “busy” once, on purpose); step 8 uses the real one.
//
// Needs: Redis, started on the app's Setup page.
import { basename, join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { LARGE, noorsUpload } from '../../data/make-legal.ts';
import { chunk } from '../../lib/chunk.ts';
import { parseFile } from '../../lib/parse.ts';
import { makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';
import { CH4 } from '../../lib/space.ts';

const files = (await noorsUpload()).slice(38, 46).map(f => relative(LARGE, f)); // contract-0039 … contract-0046
const FLAKY = files[5]!;
const tried = new Map<string, number>();

/** Read and cut for real; embed is pretend, and busy on the first try for one file. */
async function indexOne(file: string) {
  const chunks = chunk(await parseFile(join(LARGE, file)));
  const n = (tried.get(file) ?? 0) + 1; tried.set(file, n);
  if (file === FLAKY && n === 1) throw new Error('embedder busy (503)');
  await sleep(100);
  return chunks.length;
}

console.log('— v1: one loop —');
let i = 0;
try {
  for (const file of files) { await indexOne(file); console.log(`  ✓ ${basename(file)}`); i++; }
} catch (e) {
  console.log(`  ✗ ${basename(files[i]!)}: ${(e as Error).message}`);
  console.log(`  The loop stops. ${files.length - i - 1} files after it are never tried: ${files.slice(i + 1).map(f => basename(f)).join(', ')}\n`);
}

console.log('— the queue: one job per file, 3 tries, waiting 0.5 s then 1 s (step 8 waits 1 s then 2 s) —');
tried.clear();
const queue = makeQueue<{ file: string }>('when-it-fails', CH4.id);
await queue.obliterate({ force: true });
await queue.addBulk(files.map(file => ({ name: 'index', data: { file }, opts: { attempts: 3, backoff: { type: 'exponential', delay: 500 } } })));
const t0 = performance.now(), at = () => `${((performance.now() - t0) / 1000).toFixed(1).padStart(4)} s`;
const worker = makeWorker<{ file: string }, number>('when-it-fails', job => indexOne(job.data.file), { prefix: CH4.id, concurrency: 2 });
worker.on('completed', (job, n) => console.log(`  ${at()}  ✓ ${basename(job.data.file)} · ${n} chunks${job.attemptsMade > 1 ? ` · on try ${job.attemptsMade}` : ''}`));
worker.on('failed', (job, err) => {
  const last = job!.attemptsMade >= 3;
  console.log(`  ${at()}  ✗ ${basename(job!.data.file)}: ${err.message} · try ${job!.attemptsMade} of 3${last ? ' · to the failed list' : ' · will retry'}`);
});
await waitUntilDone(queue);
await worker.close();

const failed = await queue.getFailed();
const done = (await queue.getJobCounts('completed')).completed;
console.log(`\n${done} of ${files.length} done. The failed list: ${failed.map(j => `${basename(j.data.file)} (“${j.failedReason}”, ${j.attemptsMade} tries)`).join(', ')}`);
console.log('A busy embedder fixes itself, so a retry works. A broken file never will: it waits in the failed list, with its reason,');
console.log('until someone fixes the file and calls job.retry(). Everything else carried on.');
await queue.close();
process.exit(0);
