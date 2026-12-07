// Tune ef_search
// Try shortlists of 10 to 200: how close to exact search does HNSW get, and how much slower does it become?
import { embedQuery } from '../../lib/ai.ts';
import { fmt, stats } from '../../lib/bench.ts';
import { hasIndex, sql, toVector } from '../../lib/db.ts';
import { loadQuestions } from '../../lib/eval.ts';
import { EF_SEARCH } from '../../lib/search.ts';

if (!(await hasIndex('chunks_hnsw'))) { console.log('Run step 01 first: it builds the index.'); process.exit(1); }
const vectors = await Promise.all((await loadQuestions()).map(q => embedQuery(q.q).then(toVector)));
const exact = await Promise.all(vectors.map(async v => (await sql`select id from chunks order by embedding <=> ${v}::vector limit 10`).map((r: { id: number }) => r.id)));

console.log('ef_search   recall vs. exact   p50       p95');
for (const ef of [10, 20, 40, 100, 200, 400]) {
  const ms: number[] = [];
  let overlap = 0;
  for (let round = 0; round < 2; round++) for (const [i, v] of vectors.entries()) {
    const t = performance.now();
    const ids = await sql.begin(async tx => {
      await tx.unsafe(`set local hnsw.ef_search = ${ef}`);
      return (await tx`select id from chunks order by embedding::halfvec(2560) <=> ${v}::halfvec(2560) limit 10`).map((r: { id: number }) => r.id);
    });
    if (round) { ms.push(performance.now() - t); overlap += ids.filter((id: number) => exact[i]!.includes(id)).length / 10; }
  }
  const s = stats(ms);
  console.log(`${String(ef).padStart(9)}   ${(overlap / vectors.length).toFixed(3).padStart(16)}   ${fmt(s.p50).padEnd(8)}  ${fmt(s.p95)}`);
}
console.log(`\nPick the smallest ef_search whose recall you are happy with. lib/search.ts uses ${EF_SEARCH}.`);
process.exit(0);
