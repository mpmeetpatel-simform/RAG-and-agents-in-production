// `pnpm worker` (node app/worker.ts): index workers (chapter 4) that keep running and wait for jobs.
// Start as many as you like, in more terminals or on more machines: they all take jobs from the same queue in Redis.
import { startIndexWorkers } from '../lib/background.ts';

const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 2);
const at = () => new Date().toISOString().slice(11, 19);
const worker = startIndexWorkers({
  concurrency,
  onDone: r => console.log(`${at()}  ${r.case.padEnd(8)} ${r.path}${r.copyOf ? ` (same bytes as ${r.copyOf})` : r.embedded ? ` (${r.embedded} chunks embedded)` : ''}`),
  onFail: (job, err, final) => console.log(`${at()}  ${final ? 'FAILED ' : 'retry  '} ${job.data.path}: ${err.message}`),
});
console.log(`Worker ready: ${concurrency} jobs at once. Waiting for files… (Ctrl+C to stop)`);

// Finish the jobs in hand before exiting, so nothing is left half-done.
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, async () => {
  console.log('\nStopping after the current jobs…');
  await worker.close();
  process.exit(0);
});
