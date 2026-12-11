// One query does it all
// Meaning, company, role, latest version, file type and a join, in one SQL statement. Then ask Postgres how it ran it.
import { embedQuery } from '../../lib/ai.ts';
import { hasColumn, sql, toVector } from '../../lib/db.ts';

const question = process.argv.slice(2).join(' ') || 'What is the hotel limit when travelling?';
const tenant = 'simform', groups = ['employees'];
const [tenants, versions] = [await hasColumn('chunks', 'tenant'), await hasColumn('documents', 'status')];
if (!tenants || !versions) { console.log('This query needs the columns from chapters 5 (versions) and 6 (tenants). Run those steps first.'); process.exit(1); }

const vector = toVector(await embedQuery(question));
const text = `
select d.path, d.version, c.heading,
       round((1 - (c.embedding <=> $1::vector))::numeric, 3) as score
from chunks c
join documents d on d.id = c.document_id              -- metadata lives on the document
where c.tenant = $2                                    -- only this company (chapter 6)
  and (cardinality(c.groups) = 0 or c.groups && $3)    -- only what this person may read (chapter 6)
  and d.status = 'current'                             -- only the latest version (chapter 5)
  and d.path not like '%.csv'                          -- any other filter: here, no raw spreadsheets
order by c.embedding <=> $1::vector                    -- closest meaning first (cosine distance)
limit 5`;
console.log(`Question: ${question}\nAs: ${tenant}, groups ${JSON.stringify(groups)}\n${text}\n`);
const rows = await sql.unsafe(text, [vector, tenant, `{${groups.join(',')}}`]);
console.table(rows);

// EXPLAIN shows the plan Postgres picked: which index, how many rows it looked at, how long it took.
const plan = await sql.unsafe(`explain (analyze, costs off, timing off, summary on) ${text}`, [vector, tenant, `{${groups.join(',')}}`]);
console.log('How Postgres ran it (EXPLAIN ANALYZE):');
for (const r of plan) {
  const line = String(r['QUERY PLAN']).replace(/'\[[^\]]{40,}\]'::vector/g, '$1 (the question vector)');
  if (!/Buffers|Storage:|Heap Blocks|Index Searches|Planning:$/.test(line)) console.log('  ' + line);
}
console.log(`
Read it from the bottom up:
  Seq Scan on chunks       read every chunk, kept this company's and this person's
  Index Scan on documents  used an index to find only current versions
  Join                     paired each chunk with its document
  Sort … top-N             measured the distance for every chunk left, kept the 5 closest
It is exact, and it reads everything. That's fine for 3,000 chunks; chapter 8 is about millions.

A dedicated vector database would need tenant, groups, version and path copied into it and kept in sync.
Here they are just columns, in the same transaction as the vectors.`);
process.exit(0);
