// When the filter empties the index's shortlist
// HNSW finds its nearest chunks first, then the filter keeps only Initech's. With a big database, that can leave nothing.
import { embedQuery } from '../../lib/ai.ts';
import { hasIndex, sql, toVector } from '../../lib/db.ts';

if (!(await hasIndex('chunks_hnsw'))) { console.log('This needs the HNSW index from chapter 8, step 03.'); process.exit(1); }
const [{ n }] = await sql`select count(*)::int as n from chunks where tenant = 'initech'`;
const [{ all }] = await sql`select count(*)::int as all from chunks`;
const v = toVector(await embedQuery('How do I claim a taxi?'));
const query = (db: typeof sql) => db`select c.id from chunks c where c.tenant = 'initech' order by c.embedding::halfvec(2560) <=> ${v}::halfvec(2560) limit 10`;

console.log(`Initech has ${n} of ${all} chunks. An Initech employee asks “How do I claim a taxi?”\n`);
const plan = (await sql`explain select c.id from chunks c where c.tenant = 'initech' order by c.embedding::halfvec(2560) <=> ${v}::halfvec(2560) limit 10`)
  .map((r: Record<string, string>) => r['QUERY PLAN']!.trim()).find((line: string) => line.includes('Scan'))!.replace(/\s+\(cost.*$/, '');
console.log(`Today Postgres is clever: Initech is so small that it fetches Initech's rows and sorts them exactly.\n  ${plan}  → ${(await query(sql)).length} results\n`);

console.log('With millions of chunks, Postgres uses the HNSW index instead. We force that here (enable_sort = off):');
for (const mode of ['off', 'strict_order']) {
  const rows = await sql.begin(async tx => {
    await tx`set local enable_sort = off`;
    await tx.unsafe(`set local hnsw.iterative_scan = ${mode}`);
    return query(tx);
  });
  console.log(`  iterative_scan = ${mode.padEnd(12)} → ${rows.length} results${rows.length < Math.min(10, n) ? '   ← the nearest chunks were all Simform’s, so the filter removed every one' : ''}`);
}
console.log('\nlib/search.ts turns iterative scan on whenever it filters by tenant.');
process.exit(0);
