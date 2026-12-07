// Your first queue
// Add five jobs to a queue, then start a worker that does them. The jobs wait in Redis until someone picks them up.
import { setTimeout as sleep } from 'node:timers/promises';
import { makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';

const queue = makeQueue<{ file: string }>('hello');
await queue.obliterate({ force: true }); // start clean each run

for (const file of ['handbook.pdf', 'leave-policy.docx', 'travel-policy.md', 'it-security.html', 'benefits.xlsx'])
  await queue.add('ingest', { file });
console.log('Waiting in Redis:', await queue.getJobCounts('waiting', 'active', 'completed'));
console.log('\nNo worker yet, so nothing happens. Now a worker starts:\n');

const started = performance.now();
const worker = makeWorker<{ file: string }>('hello', async job => {
  await sleep(300); // pretend to parse and embed
  console.log(`  ${Math.round(performance.now() - started).toString().padStart(5)} ms  done: ${job.data.file}`);
});

await waitUntilDone(queue);
await worker.close();
console.log('\nAfter:', await queue.getJobCounts('waiting', 'active', 'completed'));
console.log('One job at a time: 5 × 300 ms ≈ 1.5 s. Next step: more at once.');
await queue.close();
process.exit(0);
