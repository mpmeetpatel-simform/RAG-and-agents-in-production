// Batch the embedding calls
// Embed the same 64 chunks in batches of 1, 8, 32 and 64, and compare chunks per second.
import { embedMany } from 'ai';
import { join } from 'node:path';
import { embeddingModel, EMBED_MODEL } from '../../lib/ai.ts';
import { chunk } from '../../lib/chunk.ts';
import { DOCS, listFiles } from '../../lib/ingest.ts';
import { parseFile } from '../../lib/parse.ts';

const texts: string[] = [];
for (const file of await listFiles(join(DOCS, 'simform'))) {
  texts.push(...chunk(await parseFile(file)).map(c => c.text));
  if (texts.length >= 64) break;
}
const sample = texts.slice(0, 64);
const model = embeddingModel(EMBED_MODEL);
await embedMany({ model, values: sample.slice(0, 4) }); // warm up the model

console.log('batch size   time      chunks/sec');
for (const size of [1, 8, 32, 64]) {
  const started = performance.now();
  for (let i = 0; i < sample.length; i += size) await embedMany({ model, values: sample.slice(i, i + size) });
  const s = (performance.now() - started) / 1000;
  console.log(`${String(size).padStart(10)}   ${s.toFixed(2).padStart(5)} s   ${(sample.length / s).toFixed(1)}`);
}
console.log('\nBigger batches are faster: fewer trips, and the model works on several at once. lib/ai.ts sends 32 at a time.');
process.exit(0);
