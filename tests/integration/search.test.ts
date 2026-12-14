// Chapter 3's search, on the real Qdrant collection (ch03). Needs Qdrant with Simform's files indexed
// (Playground → 4 → Index, or step file 03) and the embedder running; skipped otherwise.
import { expect, test } from 'vitest';
import { embedQuery } from '../../lib/ai.ts';
import { evaluate } from '../../lib/eval.ts';
import { pgCopy } from '../../lib/pgcopy.ts';
import { ch3 } from '../../lib/qdrant.ts';
import { retrieve } from '../../lib/rag.ts';

const ready = await ch3.count().then(n => n > 0, () => false);
const find = async (question: string, k = 5) => (await ch3.nearest(await embedQuery(question), k)).map(p => p.payload);

test.skipIf(!ready)('Leo’s question finds the annual leave section first', async () => {
  const [top] = await find('How many vacation days do I get?', 1);
  expect(top!.heading).toContain('Annual leave');
}, 30_000);

// The Playground's Postgres + pgvector store holds the same chunks and vectors, so it finds the same chunks
// (with the same scores; equal scores may come back in another order).
test.skipIf(!ready)('Postgres + pgvector finds what Qdrant finds', async () => {
  const pg = pgCopy(ch3), question = 'How many vacation days do I get?', vector = await embedQuery(question);
  const a = await retrieve(question, 5, vector, ch3), b = await pg.nearest(vector, 5);
  expect(b.map(h => h.score.toFixed(4))).toEqual(a.map(h => h.score.toFixed(4)));
  expect(b[0]!.heading).toBe(a[0]!.heading);
}, 30_000);

// Regression: the answer key must not get worse than this. Raise the bar as the course improves search.
test.skipIf(!ready)('answer key: recall@5 stays at or above 0.85', async () => {
  const { metrics } = await evaluate(q => find(q.q, 10), { quiet: true });
  expect(metrics.recall5).toBeGreaterThanOrEqual(0.85);
}, 60_000); // embeds and searches every test question: more than Vitest's default 5 s
