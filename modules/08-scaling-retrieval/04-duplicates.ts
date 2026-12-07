// Find the copies
// Thousands of chunks are the same text, like a footer on every page. Find them, remove them, and measure the index again.
// @manual Removes duplicate chunks from the database.
import { embedQuery } from '../../lib/ai.ts';
import { hasIndex, sql, toVector } from '../../lib/db.ts';
import { loadQuestions } from '../../lib/eval.ts';

if (!(await hasIndex('chunks_hnsw'))) { console.log('Run step 01 first: it builds the index.'); process.exit(1); }
const MIN_DOCS = 5; // the same text in 5 or more documents is boilerplate

const [{ n, distinct }] = await sql`select count(*)::int as n, count(distinct content)::int as distinct from chunks`;
console.log(`${n} chunks, but only ${distinct} different texts.\n\nThe most copied:`);
for (const r of await sql`select content, count(distinct document_id)::int as docs from chunks group by content order by docs desc limit 6`)
  console.log(`  ${String(r.docs).padStart(4)} documents  “${r.content.replace(/\s+/g, ' ').slice(0, 70)}”`);

// How well does the index match exact search right now?
const vectors = await Promise.all((await loadQuestions()).map(q => embedQuery(q.q).then(toVector)));
async function recallVsExact() {
  let overlap = 0;
  for (const v of vectors) {
    const exact = (await sql`select id from chunks order by embedding <=> ${v}::vector limit 10`).map((r: { id: number }) => r.id);
    const fast = (await sql`select id from chunks order by embedding::halfvec(2560) <=> ${v}::halfvec(2560) limit 10`).map((r: { id: number }) => r.id);
    overlap += fast.filter((id: number) => exact.includes(id)).length / 10;
  }
  return (overlap / vectors.length).toFixed(3);
}
console.log(`\nRecall vs. exact with the copies: ${await recallVsExact()}`);

// Remember the boilerplate, so future ingests skip it too (lib/ingest.ts checks this table).
await sql`create table if not exists boilerplate (content text primary key)`;
await sql`insert into boilerplate (content)
  select content from chunks group by content having count(distinct document_id) >= ${MIN_DOCS}
  on conflict do nothing`;
const removed = await sql`delete from chunks where content in (select content from boilerplate)`;
console.log(`\nRemoved ${removed.count} boilerplate chunks (text found in ${MIN_DOCS}+ documents). Rebuilding the index…`);
await sql`reindex index chunks_hnsw`;

console.log(`Recall vs. exact without them: ${await recallVsExact()}`);
const [{ left }] = await sql`select count(*)::int as left from chunks`;
console.log(`${left} chunks left.`);
process.exit(0);
