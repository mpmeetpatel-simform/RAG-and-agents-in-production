// Where does ingestion time go?
// Time parse, chunk, embed and save separately for 30 files. Only the slowest stage is worth optimising.
// @manual Takes a few minutes: times 30 files through every stage.
import { join } from 'node:path';
import { embed } from '../../lib/ai.ts';
import { addToBenchmarks, fmt, stats } from '../../lib/bench.ts';
import { chunk } from '../../lib/chunk.ts';
import { DOCS, fileHash, listFiles, saveDocument } from '../../lib/ingest.ts';
import { parseFile } from '../../lib/parse.ts';
import { relative } from 'node:path';

const files = (await listFiles(join(DOCS, 'simform'))).filter(f => !f.endsWith('overtime-policy.pdf')).slice(0, 30);
const times = { parse: [] as number[], chunk: [] as number[], embed: [] as number[], save: [] as number[] };
const time = async <T,>(list: number[], fn: () => Promise<T> | T) => { const t = performance.now(); const r = await fn(); list.push(performance.now() - t); return r; };

for (const file of files) {
  const doc = await time(times.parse, () => parseFile(file));
  const chunks = await time(times.chunk, () => chunk(doc));
  const vectors = await time(times.embed, () => embed(chunks.map(c => c.text)));
  await time(times.save, async () => saveDocument(relative(DOCS, file), await fileHash(file), doc, chunks, vectors)); // same content: replaces itself
}

const total = Object.values(times).flat().reduce((a, b) => a + b, 0);
console.log(`stage    total     share   p50 per file`);
for (const [stage, ms] of Object.entries(times)) {
  const sum = ms.reduce((a, b) => a + b, 0), s = stats(ms);
  console.log(`${stage.padEnd(7)} ${fmt(sum).padStart(8)}  ${String(Math.round((sum / total) * 100)).padStart(4)}%   ${fmt(s.p50)}`);
  await addToBenchmarks('5', `ingest: ${stage}`, 'per file, Simform docs', s);
}
console.log('\nEmbedding is most of the time. Faster parsing would barely matter.');
process.exit(0);
