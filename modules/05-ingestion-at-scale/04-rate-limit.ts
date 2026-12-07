// Rate limits
// 10 workers, but at most 5 jobs start per second, so the embedding server is never flooded.
import { setTimeout as sleep } from 'node:timers/promises';
import { makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';

const queue = makeQueue('ratelimit');
await queue.obliterate({ force: true });
await queue.addBulk(Array.from({ length: 15 }, (_, i) => ({ name: 'embed', data: { i } })));

const t0 = performance.now();
const perSecond = new Map<number, number>();
const worker = makeWorker('ratelimit', async () => {
  const second = Math.floor((performance.now() - t0) / 1000);
  perSecond.set(second, (perSecond.get(second) ?? 0) + 1);
  await sleep(50);
}, { concurrency: 10, limiter: { max: 5, duration: 1000 } });
await waitUntilDone(queue);
await worker.close();

for (const [second, n] of perSecond) console.log(`second ${second}: ${'■'.repeat(n)} ${n} jobs`);
console.log('\nConcurrency 10 could start all 15 at once. The limiter holds it at 5 per second.');
await queue.close();
process.exit(0);
