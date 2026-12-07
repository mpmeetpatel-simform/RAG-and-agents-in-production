// Retries and the failed list
// One job fails twice, then works. Another always fails and ends up in the failed list. The rest are untouched.
import { makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';

const queue = makeQueue<{ file: string }>('retries');
await queue.obliterate({ force: true });
const retry = { attempts: 3, backoff: { type: 'exponential', delay: 500 } }; // waits 0.5 s, then 1 s
await queue.addBulk(['handbook.pdf', 'flaky-upload.docx', 'corrupt.pdf', 'travel-policy.md'].map(file => ({ name: 'ingest', data: { file }, opts: retry })));

const t0 = performance.now();
const at = () => `${String(Math.round(performance.now() - t0)).padStart(5)} ms`;
const worker = makeWorker<{ file: string }>('retries', async job => {
  const attempt = job.attemptsMade + 1;
  if (job.data.file === 'corrupt.pdf') throw new Error('not a valid PDF');
  if (job.data.file === 'flaky-upload.docx' && attempt < 3) throw new Error('embedder busy (503)');
  console.log(`${at()}  ✓ ${job.data.file}${attempt > 1 ? ` (attempt ${attempt})` : ''}`);
});
worker.on('failed', (job, err) => console.log(`${at()}  ✗ ${job!.data.file}: ${err.message} (attempt ${job!.attemptsMade} of 3)`));

await waitUntilDone(queue);
await worker.close();

const failed = await queue.getFailed();
console.log(`\nFailed list: ${failed.map(j => `${j.data.file} (“${j.failedReason}”)`).join(', ')}`);
console.log('Fix the file, then retry just that job: await job.retry()');
await queue.close();
process.exit(0);
