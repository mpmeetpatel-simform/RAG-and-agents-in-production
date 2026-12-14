// ② A job, and where it waits
// Add three of Noor's files to a queue, then look inside Redis: every job is a key, and its id sits in one list at a time.
// A worker then takes the jobs: watch each id move from “wait” to “active” to “completed” (or “failed”, with the reason).
//
// Needs: Redis, started on the app's Setup page.
import { basename, join, relative } from 'node:path';
import { LARGE, noorsUpload } from '../../data/make-legal.ts';
import { parseFile } from '../../lib/parse.ts';
import { makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';
import { connectRedis } from '../../lib/redis.ts';
import { CH4 } from '../../lib/space.ts';

const NAME = 'hello'; // chapter 4's keys all start with ch04 (lib/space.ts): this queue's are ch04:hello:…
const redis = connectRedis();
const queue = makeQueue<{ file: string }>(NAME, CH4.id);
await queue.obliterate({ force: true }); // start clean on every run

/** Every key BullMQ keeps for this queue, and what's in the ones that matter. */
async function look(when: string) {
  console.log(`— Redis, ${when} —`);
  for (const key of (await redis.keys(`${CH4.id}:${NAME}:*`)).sort()) {
    const type = await redis.type(key), short = key.slice(`${CH4.id}:${NAME}:`.length);
    let inside = '';
    if (['wait', 'active'].includes(short)) inside = `[${(await redis.lrange(key, 0, -1)).reverse().join(', ')}]   oldest first`;
    else if (['completed', 'failed'].includes(short)) inside = `{${(await redis.zrange(key, 0, -1)).join(', ')}}`;
    else if (/^\d+$/.test(short)) {
      const h = await redis.hgetall(key);
      inside = `name=${h.name}  data=${h.data}${h.atm ? `  tries=${h.atm}` : ''}${h.failedReason ? `  failedReason="${h.failedReason}"` : ''}${h.returnvalue ? `  returnvalue=${h.returnvalue}` : ''}`;
    } else if (short.endsWith(':lock')) inside = `held by worker ${(await redis.get(key))?.slice(0, 8)}…`;
    else continue; // BullMQ's own bookkeeping (meta, events, id counter, marker)
    console.log(`  ${key.padEnd(26)} ${type.padEnd(6)} ${inside}`);
  }
  console.log();
}

// Two contracts and one broken PDF from Noor's upload. A job holds only what the worker needs: which file.
const files = (await noorsUpload()).filter(f => /contract-00(01|02|42)\./.test(f)).map(f => relative(LARGE, f));
for (const file of files) await queue.add('index', { file }, { attempts: 1 });
console.log(`queue.add('index', { file }) × ${files.length}: ${files.map(f => basename(f)).join(', ')}\n`);
await look('after the upload: three jobs waiting, no worker yet');

// A worker: read each file for real. (Cutting and embedding come back in step 5; this step needs Redis only.)
let peeked = false;
const worker = makeWorker<{ file: string }, { blocks: number }>(NAME, async job => {
  if (!peeked) { peeked = true; await look(`while a worker holds job ${job.id}`); }
  const doc = await parseFile(join(LARGE, job.data.file));
  return { blocks: doc.blocks.length };
}, { prefix: CH4.id });
worker.on('completed', job => console.log(`  ✓ job ${job.id} ${basename(job.data.file)}`));
worker.on('failed', (job, err) => console.log(`  ✗ job ${job!.id} ${basename(job!.data.file)}: ${err.message}`));

await waitUntilDone(queue);
await worker.close();
console.log();
await look('after the worker is done');
console.log('Each id moved wait → active → completed or failed. Moving it is one step inside Redis,');
console.log('so two workers can never take the same job. The data stays in Redis: restart this program, and it is all still there.');
await queue.close();
redis.disconnect();
process.exit(0);
