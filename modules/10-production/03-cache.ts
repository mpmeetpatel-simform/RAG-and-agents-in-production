// Cache repeated questions
// Ask the same question twice: the second time comes from Redis. Then change a document and see the cache step aside.
// @manual Adds a document to the database, then removes it.
import { cached, normalize } from '../../lib/cache.ts';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { sql } from '../../lib/db.ts';
import { ingestFile } from '../../lib/ingest.ts';
import { search } from '../../lib/search.ts';

const ask = async (question: string) => {
  const t = performance.now();
  const { value, hit } = await cached(['search', 'rerank', 'simform', 'no groups', normalize(question)], () => search(question, 'rerank', { k: 5, tenant: 'simform', groups: [] }));
  console.log(`  ${hit ? 'cache hit ' : 'searched  '} ${String(Math.round(performance.now() - t)).padStart(5)} ms   “${question}” → ${value[0]?.heading}`);
};

console.log('Monday, 9:00:');
await ask('How many vacation days do I get per year?');
await ask('How many vacation days do I get per year?');
await ask('how many vacation days do i get per year');

// A document changes: new chunks appear, so the data version changes and old cache entries no longer match.
console.log('\nHR adds a document…');
const root = join(import.meta.dirname, '..', '..', 'data', '.cache', 'demo');
const file = join(root, 'simform', 'cache-demo.md');
await mkdir(dirname(file), { recursive: true });
await writeFile(file, '# Office notice\n\n## Plants\nPlease water the plants on your floor on Fridays.\n');
await ingestFile(file, { root });
await ask('How many vacation days do I get per year?');
await sql`delete from documents where path = 'simform/cache-demo.md'`; // its chunks go with it (on delete cascade)
await rm(file);

console.log('\nThe cache key holds the question (normalised) and the data version, so a changed document never gets an old result.');
process.exit(0);
