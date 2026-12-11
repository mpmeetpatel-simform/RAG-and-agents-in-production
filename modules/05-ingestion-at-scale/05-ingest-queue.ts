// Ingest through the queue
// Queue every Simform file (the file's hash is the job id, so duplicates are ignored), and watch progress as workers ingest.
// @manual Takes a few minutes: ingests every file through the queue.
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { DOCS, fileHash, ingestFile, listFiles, type IngestResult } from '../../lib/ingest.ts';
import { makeEvents, makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';

const queue = makeQueue<{ path: string }>('ingest-simple');
await queue.obliterate({ force: true });
const files = await listFiles(join(DOCS, 'simform'));
const jobs = await Promise.all(files.map(async path => ({ name: 'ingest', data: { path }, opts: { jobId: await fileHash(path), attempts: 3 } })));
await queue.addBulk(jobs);
await queue.addBulk(jobs.slice(0, 10)); // the same files again: ignored, same ids
console.log(`Queued ${files.length} files (+10 duplicates, ignored): ${(await queue.getJobCounts('waiting')).waiting} jobs waiting.\n`);

// Anyone can watch progress, even from another process: that's what the app does.
const events = makeEvents('ingest-simple');
let done = 0;
events.on('completed', ({ returnvalue }) => {
  const r = returnvalue as unknown as IngestResult;
  done++;
  if (r.status !== 'skipped' || done % 20 === 0) console.log(`${String(done).padStart(3)}/${files.length}  ${r.status.padEnd(8)} ${r.path}`);
});

const worker = makeWorker<{ path: string }, IngestResult>('ingest-simple', job => ingestFile(job.data.path, { ocr: true }), { concurrency: 4 });
await waitUntilDone(queue);
await sleep(300);
console.log(`\n${done} done. Unchanged files were skipped by their hash, so this was fast. Change the text of one file and run again: only that file is re-ingested.`);
await worker.close(); await events.close(); await queue.close();
process.exit(0);
