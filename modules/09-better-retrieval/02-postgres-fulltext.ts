// Postgres full-text search
// Postgres can already search by words: it cuts text into word stems (lexemes) and matches them. See what that finds, and what it misses.
import { sql } from '../../lib/db.ts';

// 1. How Postgres reads text: lower-case word stems, common words (“the”, “do”) dropped.
for (const text of ['How do I fix error E-4471?', 'Overtime is paid at 1.5 times the hourly rate.'])
  console.log(`${text.padEnd(48)} → ${(await sql`select to_tsvector('english', ${text})::text as v`)[0].v}`);

// 2. Search: websearch_to_tsquery turns a question into stems joined by AND; ts_rank scores how well a chunk matches.
async function fulltext(question: string, mode: 'and' | 'or') {
  const query = mode === 'and' ? sql`websearch_to_tsquery('english', ${question})`
    : sql`to_tsquery('english', replace(plainto_tsquery('english', ${question})::text, '&', '|'))`;
  return sql`
    select d.path, c.heading, round(ts_rank(to_tsvector('english', c.content), ${query})::numeric, 3) as rank
    from chunks c join documents d on d.id = c.document_id
    where to_tsvector('english', c.content) @@ ${query} and c.tenant = 'simform'
    order by rank desc limit 3`;
}
for (const q of ['error E-4471', 'How is overtime paid?', 'How many vacation days do I get?']) {
  for (const mode of ['and', 'or'] as const) {
    const rows = await fulltext(q, mode);
    console.log(`\n“${q}” (${mode === 'and' ? 'every word' : 'any word'}): ${rows.length ? '' : 'nothing'}`);
    for (const r of rows) console.log(`  ${String(r.rank).padStart(6)}  ${r.path.split('/').pop()} › ${r.heading.split(' › ').pop()}`);
  }
}
console.log(`
- Exact codes work: “4471” is a word, so the right article is found.
- Stems help: “paid” also matches “pay” and “paying”.
- Meaning doesn't: no chunk says “vacation”, so “every word” finds nothing, and “any word” ranks
  whatever says “days” most. The leave policy says “annual leave”.
- ts_rank only counts matches. It doesn't know “4471” is rare and “days” is everywhere. BM25 does: next step.`);
process.exit(0);
