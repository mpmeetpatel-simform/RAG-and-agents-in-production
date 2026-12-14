// ⑧ Noor's upload, for real
// Upload Noor's files; workers read, cut, embed and store each in Qdrant, asking step 5's one question first.
// The upload answers at once; the progress is read from Redis every 2 s. The broken PDF ends in the failed list, with why;
// a copy is stored once. Then she uploads them all again: every job runs, and nothing is embedded.
// Start with 100 files (a few minutes; it includes one copy and one broken PDF); give a bigger number for more, up to 3000.
// More workers: run `pnpm worker` in other terminals while this runs, or open the Playground: they share the queue.
// The files show up in the Playground's chapter 4 tab (under simform/legal/), and its chat can answer from them.
//
// Needs: Redis, the Embedder and Qdrant, started on the app's Setup page.
// @manual Takes a few minutes: embeds every file it's given.
import { setTimeout as sleep } from 'node:timers/promises';
import { LARGE, noorsUpload } from '../../data/make-legal.ts';
import { embed } from '../../lib/ai.ts';
import { closeBackground, finishedSince, indexQueue, startIndexWorkers, store, uploadFiles, type Case } from '../../lib/background.ts';

const count = process.argv[2] ?? '100';
// A stopped embedder would fail every job 3 times. Retries are for hiccups, not for a service nobody started.
try { await embed(['ping']); await store.exists(); } catch (e) { console.log((e as Error).message); process.exit(1); }

const files = (await noorsUpload()).slice(0, Number(count));
const worker = startIndexWorkers({
  concurrency: 2,
  onFail: (job, err, final) => console.log(`         ${final ? '✗ failed' : '↻ retry '}  ${job.data.path}: ${err.message}${final ? '' : ` (try ${job.attemptsMade} of 3)`}`),
});

async function upload(title: string) {
  const t0 = Date.now();
  await uploadFiles(files, LARGE);                              // names like simform/legal/contract-0001.md
  console.log(`\n${title}: ${files.length.toLocaleString('en')} files stored and queued in ${Date.now() - t0} ms. Noor's page: “${files.length.toLocaleString('en')} files received.”`);
  for (;;) {
    const c = await indexQueue.getJobCounts('waiting', 'active', 'delayed');
    const done = (await finishedSince(t0)).length, failed = (await indexQueue.getFailed()).filter(j => (j.finishedOn ?? 0) >= t0).length;
    const bar = '█'.repeat(Math.round(((done + failed) / files.length) * 24)).padEnd(24, '░');
    console.log(`  ${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s  ${bar}  ${done} done · ${c.active} running · ${c.waiting} waiting · ${c.delayed} to retry · ${failed} failed`);
    if (c.waiting! + c.active! + c.delayed! === 0) break;
    await sleep(2000);
  }
  const results = await finishedSince(t0);
  const cases = Object.fromEntries((['new', 'version', 'copy', 'same', 'deleted', 'empty'] as Case[]).map(k => [k, results.filter(r => r.case === k).length]));
  const failed = (await indexQueue.getFailed()).filter(j => (j.finishedOn ?? 0) >= t0);
  console.log(`  ${cases.new} new · ${cases.copy} ${cases.copy === 1 ? 'copy' : 'copies'} (not embedded) · ${cases.same} unchanged · ${cases.empty} empty · ${failed.length} failed`);
  console.log(`  ${results.reduce((n, r) => n + r.embedded, 0)} chunks embedded · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return failed;
}

for (const f of await upload('The upload')) console.log(`  failed: ${f.data.path}  “${f.failedReason}” after ${f.attemptsMade} tries`);
await upload('She uploads them all again');

await worker.close();
console.log(`\nQdrant (collection ${store.name}) now holds ${(await store.count()).toLocaleString('en')} chunks. Which files made it in? All of them, once, or the failed list says why not.`);
await closeBackground();
process.exit(0);
