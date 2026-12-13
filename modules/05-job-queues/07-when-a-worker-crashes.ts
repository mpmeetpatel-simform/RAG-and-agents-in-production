// ⑦ When a worker crashes
// Worker A takes 12 of Noor's files, two at a time. Halfway, it is killed: no goodbye, no clean-up, like a laptop dying.
// The two jobs it held stay “active” with nobody on them. When their locks run out, BullMQ puts them back in the queue,
// and worker B does them again. Doing a file twice is safe: storing it overwrites, so each file is stored exactly once.
// Pretend work (1 s a file); short locks (4 s, BullMQ's default is 30 s) so the run is short.
//
// Needs: Redis, started on the app's Setup page.
// @manual Starts and kills worker programs; takes about 10 seconds.
import { spawn, type ChildProcess } from 'node:child_process';
import { basename, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { LARGE, noorsUpload } from '../../data/make-legal.ts';
import { makeEvents, makeQueue, makeWorker } from '../../lib/queue.ts';
import { connectRedis } from '../../lib/redis.ts';
import { CH5 } from '../../lib/space.ts';

const NAME = 'crash-test', STORED = CH5.key('crash-test:stored'), STARTED = CH5.key('crash-test:started');
const redis = connectRedis();

// ---------- the worker program (this same file, started with --worker A) ----------
if (process.argv[2] === '--worker') {
  const me = process.argv[3]!;
  makeWorker<{ file: string }>(NAME, async job => {
    const f = basename(job.data.file);
    console.log(`      worker ${me} ▶ ${f}`);
    await redis.hincrby(STARTED, f, 1);
    await sleep(1000);                                   // pretend: read → cut → embed
    await redis.hset(STORED, f, `stored by ${me}`);      // store: overwrites, like chapter 5's store: same chunk ids
  }, { prefix: CH5.id, concurrency: 2, lockDuration: 4000, stalledInterval: 1000 });
  await new Promise(() => {}); // run until killed
}

// ---------- the test ----------
const queue = makeQueue<{ file: string }>(NAME, CH5.id);
await queue.obliterate({ force: true });
await redis.del(STORED, STARTED);
const files = (await noorsUpload()).slice(0, 12).map(f => relative(LARGE, f));
await queue.addBulk(files.map(file => ({ name: 'index', data: { file } })));
console.log(`${files.length} files queued.\n`);

const start = (name: string): ChildProcess => spawn(process.execPath, [import.meta.filename, '--worker', name], { stdio: ['ignore', 'inherit', 'inherit'] });
const counts = async () => { const c = await queue.getJobCounts('waiting', 'active', 'completed'); return `${c.completed} done · ${c.active} active · ${c.waiting} waiting`; };

// BullMQ announces a stalled job (an active job whose lock ran out) on the queue's event stream, in Redis too.
const events = makeEvents(NAME, CH5.id);
const t0 = performance.now(), at = () => `${((performance.now() - t0) / 1000).toFixed(1).padStart(4)} s`;
events.on('stalled', async ({ jobId }) => console.log(`  ${at()}  ⏱ lock ran out: job ${jobId} (${basename((await queue.getJob(jobId))?.data.file ?? '')}) goes back in the queue`));

const a = start('A');
while ((await queue.getJobCounts('completed')).completed < 4) await sleep(100);
await sleep(300); // A is now halfway through its next two files
const held = (await queue.getActive()).map(j => basename(j.data.file));
a.kill('SIGKILL');
console.log(`\n  ${at()}  💥 worker A killed while holding ${held.join(' and ')}. ${await counts()}`);
console.log('     Those jobs still say “active”, but nobody renews their locks.\n');

await sleep(1500);
const b = start('B');
console.log(`  ${at()}  worker B starts. ${await counts()}`);
while ((await queue.getJobCounts('completed')).completed < files.length) await sleep(200);
console.log(`  ${at()}  ${await counts()}`);
b.kill();
await events.close();

const started = await redis.hgetall(STARTED), stored = await redis.hlen(STORED);
const twice = Object.entries(started).filter(([, n]) => Number(n) > 1).map(([f]) => f);
console.log(`\nJobs started: ${Object.values(started).reduce((s, n) => s + Number(n), 0)} for ${files.length} files. Started twice (the crash): ${twice.join(', ') || 'none'}.`);
console.log(`Files stored: ${stored} of ${files.length}, each exactly once.`);
console.log(stored === files.length ? '✓ The crash cost a few seconds. Nothing was lost, nothing was stored twice.' : '✗ Something is missing.');
await queue.close();
redis.disconnect();
process.exit(0);
