// Smaller vectors
// What each chunk's vector costs on disk, and whether the first 1,024 of 2,560 numbers still find the same chunks.
import { embedQuery } from '../../lib/ai.ts';
import { sql, toVector } from '../../lib/db.ts';
import { loadQuestions } from '../../lib/eval.ts';
import { normalize } from '../../lib/math.ts';

const [size] = await sql`select avg(pg_column_size(embedding))::int as full, avg(pg_column_size(embedding::halfvec(2560)))::int as half,
  avg(pg_column_size(subvector(embedding, 1, 1024)))::int as short, count(*)::int as n from chunks`;
const mb = (bytes: number) => `${((bytes * size.n) / 1e6).toFixed(1)} MB`;
console.log(`Per chunk:  vector(2560) ${size.full} B   halfvec(2560) ${size.half} B   first 1,024 numbers ${size.short} B`);
console.log(`All ${size.n} chunks:  ${mb(size.full)}   ${mb(size.half)}   ${mb(size.short)}`);
const [{ idx }] = await sql`select coalesce(pg_relation_size('chunks_hnsw'), 0)::bigint as idx`.catch(() => [{ idx: 0 }]);
if (Number(idx)) console.log(`HNSW index (halfvec): ${(Number(idx) / 1e6).toFixed(1)} MB`);

// Same question, exact search twice: all 2,560 numbers, then only the first 1,024 (Matryoshka). How many of the top 10 match?
let same = 0;
const questions = await loadQuestions();
for (const q of questions) {
  const v = await embedQuery(q.q);
  const full = (await sql`select id from chunks order by embedding <=> ${toVector(v)}::vector limit 10`).map((r: { id: number }) => r.id);
  const short = (await sql`select id from chunks order by l2_normalize(subvector(embedding, 1, 1024)) <=> ${toVector(normalize(v.slice(0, 1024)))}::vector limit 10`).map((r: { id: number }) => r.id);
  same += short.filter((id: number) => full.includes(id)).length / 10;
}
console.log(`\nWith only the first 1,024 numbers, search finds ${((same / questions.length) * 10).toFixed(1)} of the same top 10 chunks (${questions.length} questions).`);
console.log('If that is close to 10, 60% less storage is worth it. Here we keep all 2,560: storage is not our problem yet.');
process.exit(0);
