// Needs Postgres with Simform ingested (chapter 4) and the embedder running.
import { expect, test } from 'vitest';
import { join } from 'node:path';
import { sql } from '../../lib/db.ts';
import { evaluate } from '../../lib/eval.ts';
import { DOCS, ingestFile } from '../../lib/ingest.ts';
import { denseSearch } from '../../lib/search.ts';

test('a question about vacation finds the annual leave section first', async () => {
  const [top] = await denseSearch('How many vacation days do I get?', { k: 1 });
  expect(top!.heading).toContain('Annual leave');
});

test('ingesting the same file twice keeps one copy', async () => {
  const file = join(DOCS, 'simform', 'travel-policy.md');
  await ingestFile(file, { force: true });
  await ingestFile(file, { force: true });
  const [{ copies }] = await sql`select count(*)::int as copies from documents where path = 'simform/travel-policy.md'`;
  const [{ dupes }] = await sql`select count(*)::int as dupes from (select n from chunks c join documents d on d.id = c.document_id where d.path = 'simform/travel-policy.md' group by n having count(*) > 1) x`;
  expect(copies).toBe(1);
  expect(dupes).toBe(0);
});

// Regression: the answer key must not get worse than this. Raise the bar as the course improves search.
test('answer key: recall@5 stays at or above 0.85', async () => {
  const { metrics } = await evaluate(q => denseSearch(q.q, { k: 10, tenant: q.tenant }), { quiet: true });
  expect(metrics.recall5).toBeGreaterThanOrEqual(0.85);
}, 30_000); // embeds and searches every test question: more than Vitest's default 5 s
