// More cooks
// The same 20 jobs with concurrency 1, 5 and 20. Work that mostly waits (on a server, a disk) gets much faster.
import { setTimeout as sleep } from 'node:timers/promises';
import { makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';

const queue = makeQueue('concurrency');
console.log('concurrency   time      jobs/sec');
for (const concurrency of [1, 5, 20]) {
  await queue.obliterate({ force: true });
  await queue.addBulk(Array.from({ length: 20 }, (_, i) => ({ name: 'job', data: { i } })));
  const started = performance.now();
  const worker = makeWorker('concurrency', async () => { await sleep(200); }, { concurrency });
  await waitUntilDone(queue);
  const s = (performance.now() - started) / 1000;
  await worker.close();
  console.log(`${String(concurrency).padStart(11)}   ${s.toFixed(2)} s   ${(20 / s).toFixed(1)}`);
}
console.log('\nThis only works because each job waits. Embedding is limited by the model server, so more workers there just queue up (next steps).');
await queue.close();
process.exit(0);
