// More workers, but where?
// Parse 300 archive files with 1, 4 and 8 parse workers. CPU work scales with workers; the embedder would not.
// @manual Takes a few minutes: parses 300 files, three times.
import { join } from 'node:path';
import { chunk } from '../../lib/chunk.ts';
import { listFiles } from '../../lib/ingest.ts';
import { parseFile } from '../../lib/parse.ts';
import { makeQueue, makeWorker, waitUntilDone } from '../../lib/queue.ts';

const files = (await listFiles(join(import.meta.dirname, '..', '..', 'data', 'large', 'simform'))).slice(0, 300);
const queue = makeQueue<{ path: string }>('parse-bench');
console.log('parse workers   time     files/sec');
for (const concurrency of [1, 4, 8]) {
  await queue.obliterate({ force: true });
  await queue.addBulk(files.map(path => ({ name: 'parse', data: { path } })));
  const started = performance.now();
  const worker = makeWorker<{ path: string }>('parse-bench', async job => { chunk(await parseFile(job.data.path)); }, { concurrency });
  await waitUntilDone(queue);
  await worker.close();
  const s = (performance.now() - started) / 1000;
  console.log(`${String(concurrency).padStart(13)}   ${s.toFixed(2).padStart(5)} s   ${(files.length / s).toFixed(0)}`);
}
console.log('\nParsing these small files is fast either way: the embed stage is the bottleneck (step 05 shows it).');
console.log('Parse workers matter for heavy files: OCR through Docling takes about 2 s per scanned page.');
console.log('So you add embed capacity by running more model servers, not more embed workers on one server.');
await queue.close();
process.exit(0);
