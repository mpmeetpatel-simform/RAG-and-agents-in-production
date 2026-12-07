// Benchmark search
// All test questions, three times each. Split the time: embedding the question vs. the database query.
import { embedQuery } from '../../lib/ai.ts';
import { addToBenchmarks, fmt, stats } from '../../lib/bench.ts';
import { sql, toVector } from '../../lib/db.ts';
import { loadQuestions } from '../../lib/eval.ts';

const questions = await loadQuestions();
const [{ n }] = await sql`select count(*)::int as n from chunks`;
const embedMs: number[] = [], dbMs: number[] = [];
for (let round = 0; round < 3; round++) for (const q of questions) {
  let t = performance.now();
  const v = toVector(await embedQuery(q.q));
  embedMs.push(performance.now() - t);
  t = performance.now();
  await sql`select id from chunks order by embedding <=> ${v}::vector limit 10`;
  dbMs.push(performance.now() - t);
}
const e = stats(embedMs), d = stats(dbMs), all = stats(embedMs.map((x, i) => x + dbMs[i]!));
console.log(`${n} chunks · ${questions.length} questions × 3\n`);
console.log(`                   p50       p95`);
console.log(`embed question  ${fmt(e.p50).padStart(8)}  ${fmt(e.p95).padStart(8)}`);
console.log(`database query  ${fmt(d.p50).padStart(8)}  ${fmt(d.p95).padStart(8)}`);
console.log(`total           ${fmt(all.p50).padStart(8)}  ${fmt(all.p95).padStart(8)}`);
await addToBenchmarks('8', 'search: database query', `exact, ${n} chunks`, d);
await addToBenchmarks('8', 'search: embed question', 'qwen3-embedding-4b', e);
console.log('\nThe database part compares the question with every chunk, so it grows with every file you add. The next steps fix that.');
process.exit(0);
