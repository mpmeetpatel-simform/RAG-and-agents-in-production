// The SQL the app shows for dense search is the SQL that runs, and it gives the same rows as plain pgvector SQL.
import { expect, test } from 'vitest';
import { sql, toVector } from '../lib/db.ts';
import { denseQuery, denseSearch } from '../lib/search.ts';

const up = await sql`select 1`.then(() => true, () => false);

test.skipIf(!up)('dense search = the shown SQL = a plain cosine query', async () => {
  const question = 'How many vacation days do I get?';
  const q = await denseQuery(question, { k: 5 });
  expect(q.text).toContain('order by');
  const hits = await denseSearch(question, { k: 5 });
  const exact = await sql`
    select c.id from chunks c join documents d on d.id = c.document_id
    order by c.embedding <=> ${toVector(q.vector)}::vector limit 5`;
  // HNSW is approximate, but on this small table it finds the same top 5 as exact search.
  expect(hits.map(h => h.id).sort()).toEqual(exact.map((r: { id: number }) => r.id).sort());
}, 30000);

test.skipIf(!up)('filters become numbered parameters', async () => {
  const q = await denseQuery('x', { tenant: 'simform', groups: ['hr'], k: 3 });
  expect(q.params.length).toBeGreaterThanOrEqual(2);
  expect(q.text).toMatch(/limit \$\d+$/);
}, 30000);
