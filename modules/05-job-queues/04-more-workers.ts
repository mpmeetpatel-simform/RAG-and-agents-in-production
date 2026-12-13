// ④ More workers, up to a point
// The same 100 files with 1, 2, 4, 5, 8 and 16 jobs at a time. More workers help, until they wait on something they share.
// Pretend work, with readable rules: reading a file takes 10 ms of the worker's own time; embedding takes 40 ms
// on an embedding server that handles 4 files at once. Each time below is measured.
//
// Needs: Redis, started on the app's Setup page.
import { setTimeout as sleep } from 'node:timers/promises';
import { makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';
import { CH5 } from '../../lib/space.ts';

const NAME = 'more-workers', FILES = 100, READ = 10, EMBED = 40, SLOTS = 4;

// The pretend embedding server: at most 4 files at once; the rest wait their turn.
let busy = 0;
const waiting: (() => void)[] = [];
async function embed() {
  if (busy >= SLOTS) await new Promise<void>(ok => waiting.push(ok)); else busy++;
  await sleep(EMBED);
  const next = waiting.shift();
  if (next) next(); else busy--; // hand the slot straight to the next in line
}

const queue = makeQueue(NAME, CH5.id);
console.log(`${FILES} files · read ${READ} ms each · embed ${EMBED} ms each, ${SLOTS} at a time\n`);
console.log('workers   time      files/s');
for (const workers of [1, 2, 4, 5, 8, 16]) {
  await queue.obliterate({ force: true });
  await queue.addBulk(Array.from({ length: FILES }, (_, i) => ({ name: 'index', data: { i } })));
  const started = performance.now();
  const worker = makeWorker(NAME, async () => { await sleep(READ); await embed(); }, { prefix: CH5.id, concurrency: workers });
  await waitUntilDone(queue);
  const s = (performance.now() - started) / 1000;
  await worker.close();
  console.log(`${String(workers).padStart(7)}   ${s.toFixed(2)} s   ${(FILES / s).toFixed(0).padStart(4)}  ${'█'.repeat(Math.round(FILES / s / 4))}`);
}
console.log(`\nUp to 5 workers, each one adds speed. After that the embedder's ${SLOTS} slots are always full: extra workers just wait.`);
console.log(`The limit is the shared part: at most ${SLOTS} files per ${EMBED} ms = ${(SLOTS / EMBED * 1000).toFixed(0)} files/s, however many workers you start.`);
await queue.close();
process.exit(0);
