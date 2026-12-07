// `node app/worker.ts`: ingestion workers that keep running and wait for files.
// Start as many as you like (in more terminals, or on more machines): they share the same queues.
import { createStatusTable, startWorkers } from '../lib/pipeline.ts';

await createStatusTable();
const parse = Number(process.env.PARSE_CONCURRENCY ?? 4), embed = Number(process.env.EMBED_CONCURRENCY ?? 2);
const workers = startWorkers({ parse, embed, log: line => console.log(`${new Date().toISOString().slice(11, 19)}  ${line}`) });
console.log(`Workers ready: parse × ${parse}, embed × ${embed}. Waiting for files… (Ctrl+C to stop)`);

// Finish the jobs in hand before exiting, so nothing is half-done.
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, async () => {
  console.log('\nStopping after current jobs…');
  await workers.close();
  process.exit(0);
});
