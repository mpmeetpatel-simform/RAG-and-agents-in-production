// Chaos: kill a worker mid-job
// Start a worker, queue 40 files, kill the worker with SIGKILL halfway, start a new one. Every file must end up saved exactly once.
// @manual Starts and kills workers; takes a minute or two.
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { sql } from '../../lib/db.ts';
import { listFiles } from '../../lib/ingest.ts';
import { enqueueFiles, stageCounts } from '../../lib/pipeline.ts';
import { startScript } from '../../lib/run.ts';

const root = join(import.meta.dirname, '..', '..', 'data', 'large');
const files = (await listFiles(join(root, 'simform', 'archive', 'projects'))).slice(0, 40);
if (files.length < 40) { console.log('Run chapter 5 step 10 first (the archive).'); process.exit(1); }
const rels = files.map(f => f.slice(root.length + 1));
const prefix = rels; // count only these 40 files
const startWorker = () => startScript('app/worker.ts', [], { stdio: 'ignore', env: { ...process.env, PARSE_CONCURRENCY: '2', EMBED_CONCURRENCY: '1' } });
const progress = async () => { const c = await stageCounts(prefix); return `done ${c.done}, in progress ${c.queued + c.parsing + c.embedding}, failed ${c.failed}`; };

let worker = startWorker();
await sleep(1500);
await enqueueFiles(files, root, { force: true });
console.log('Worker started, 40 files queued (forced, so they are all re-done).');
while ((await stageCounts(prefix)).done < 10) await sleep(300);
worker.kill('SIGKILL');
console.log(`\n💥 Killed the worker with SIGKILL: ${await progress()}`);
await sleep(1000);
console.log('Jobs it was holding are locked. When the lock runs out (~15 s), a new worker takes them over.\n');

worker = startWorker();
const t0 = performance.now();
for (;;) {
  const c = await stageCounts(prefix);
  if (c.done + c.failed >= files.length && c.queued + c.parsing + c.embedding === 0) break;
  console.log(`${String(Math.round((performance.now() - t0) / 1000)).padStart(3)} s  ${await progress()}`);
  await sleep(3000);
}
worker.kill();

const docs = await sql`select path, count(*)::int as copies from documents where path = any(${rels}) group by path`;
const dupChunks = await sql`select count(*)::int as n from (select document_id, n from chunks c join documents d on d.id = c.document_id where d.path = any(${rels}) group by document_id, n having count(*) > 1) x`;
const final = await stageCounts(prefix);
const ok = final.done === files.length && docs.length === files.length && docs.every((d: { copies: number }) => d.copies === 1) && dupChunks[0].n === 0;
console.log(`\n${await progress()}`);
console.log(`Documents saved: ${docs.length} of ${files.length}, each exactly once: ${docs.every((d: { copies: number }) => d.copies === 1) ? 'yes' : 'NO'}; duplicate chunks: ${dupChunks[0].n}`);
console.log(ok ? '\n✓ The crash only delayed work. Nothing was lost or duplicated.' : '\n✗ Something was lost or duplicated: look at saveDocument and the job ids.');
process.exit(ok ? 0 : 1);
