// Exact search vs. an HNSW index
// Look at the query plan, build an HNSW index, and compare speed and how often it finds the same chunks.
// @manual Builds an index in Postgres; takes a minute or two.
import { embedQuery } from '../../lib/ai.ts';
import { addToBenchmarks, fmt, stats } from '../../lib/bench.ts';
import { sql, toVector } from '../../lib/db.ts';
import { loadQuestions } from '../../lib/eval.ts';

const questions = await loadQuestions();
const vectors = await Promise.all(questions.map(q => embedQuery(q.q).then(toVector)));
const [{ n }] = await sql`select count(*)::int as n from chunks`;
const exact = (v: string) => sql`select id from chunks order by embedding <=> ${v}::vector limit 10`;
const indexed = (v: string) => sql`select id from chunks order by embedding::halfvec(2560) <=> ${v}::halfvec(2560) limit 10`;
const plan = async (orderBy: string) => (await sql.unsafe(`explain select id from chunks order by ${orderBy} limit 10`, [vectors[0]]))
  .map((r: Record<string, string>) => `   ${r['QUERY PLAN']!.trim().slice(0, 72)}`).join('\n');
const EXACT = 'embedding <=> $1::vector', INDEXED = 'embedding::halfvec(2560) <=> $1::halfvec(2560)';
const time = async (q: (v: string) => Promise<{ id: number }[]>) => { const ms: number[] = [], ids: number[][] = []; for (const v of vectors) { const t = performance.now(); ids.push((await q(v)).map(r => r.id)); ms.push(performance.now() - t); } return { s: stats(ms), ids }; };

await sql`drop index if exists chunks_hnsw`;
console.log(`${n} chunks.\n\nWithout an index, the plan reads every row:\n${await plan(EXACT)}`);
await time(exact);
const before = await time(exact);
console.log(`exact:  p50 ${fmt(before.s.p50)}  p95 ${fmt(before.s.p95)}\n`);

let t = performance.now();
await sql`create index chunks_hnsw on chunks using hnsw ((embedding::halfvec(2560)) halfvec_cosine_ops) with (m = 16, ef_construction = 64)`;
console.log(`Built the HNSW index in ${fmt(performance.now() - t)}.\n\nWith the index:\n${await plan(INDEXED)}`);
await time(indexed);
const after = await time(indexed);
const overlap = after.ids.reduce((sum, ids, i) => sum + ids.filter(id => before.ids[i]!.includes(id)).length / 10, 0) / vectors.length;
console.log(`HNSW:   p50 ${fmt(after.s.p50)}  p95 ${fmt(after.s.p95)}   ·  recall vs. exact (top 10): ${overlap.toFixed(3)}`);
if (overlap < 0.8) console.log(`\nMuch faster, but it only finds ${Math.round(overlap * 10)} of the exact top 10. That's lower than an index should do. Step 02 finds out why.`);
await addToBenchmarks('8', 'search: database query', `exact, ${n} chunks`, before.s);
await addToBenchmarks('8', 'search: database query', `HNSW halfvec, ${n} chunks`, after.s);
console.log('\nFrom now on lib/search.ts searches through the index automatically.');
process.exit(0);
