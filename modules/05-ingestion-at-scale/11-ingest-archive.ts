// Ingest the archive
// Queue all 2,000 files and watch the assembly line work. Uses `node app/worker.ts` if it's running, otherwise starts workers here.
// @manual Takes a while: ingests 2,000 files.
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { listFiles } from '../../lib/ingest.ts';
import { enqueueFiles, stageCounts, startWorkers, workersRunning } from '../../lib/pipeline.ts';
import { sql } from '../../lib/db.ts';

const root = join(import.meta.dirname, '..', '..', 'data', 'large');
const files = await listFiles(join(root, 'simform'));
if (!files.length) { console.log('No archive yet. Run step 04 first.'); process.exit(1); }

const { queued, skipped } = await enqueueFiles(files, root);
console.log(`${queued} files queued, ${skipped} already in the database and unchanged.\n`);

const own = (await workersRunning()) ? null : startWorkers({ parse: 4, embed: 2 });
console.log(own ? 'No workers running elsewhere: started parse × 4 and embed × 2 here.\n' : 'Using the workers from `node app/worker.ts`.\n');

const started = performance.now();
for (;;) {
  const c = await stageCounts('simform/archive/');
  const finished = c.done + c.empty + c.failed, s = (performance.now() - started) / 1000;
  const rate = (finished - skipped) / s;
  const eta = rate > 0 ? Math.round((files.length - finished) / rate) : 0;
  console.log(`${String(Math.round(s)).padStart(4)} s  done ${String(c.done).padStart(4)}  queued ${String(c.queued).padStart(4)}  parsing ${String(c.parsing).padStart(2)}  embedding ${String(c.embedding).padStart(4)}  failed ${c.failed}  ·  ${rate.toFixed(1)} files/s${eta ? `, ~${eta} s left` : ''}`);
  if (finished >= files.length) break;
  await sleep(5000);
}
await own?.close();
const [{ docs, chunks }] = await sql`select count(*)::int as docs, (select count(*) from chunks)::int as chunks from documents`;
console.log(`\nDatabase: ${docs} documents, ${chunks} chunks.`);
const failed = await sql`select path, error from ingest_files where stage = 'failed' limit 5`;
if (failed.length) console.log('Failed:\n' + failed.map((f: { path: string; error: string }) => `  ${f.path}: ${f.error}`).join('\n'));
process.exit(0);
