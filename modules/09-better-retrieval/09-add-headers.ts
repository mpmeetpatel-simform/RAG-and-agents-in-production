// Put the header in the vector
// Embed every chunk again as “title › section” + text. The text the LLM reads stays the same; only the vector changes.
// @manual Takes a few minutes: embeds every chunk again.
import { embed } from '../../lib/ai.ts';
import { header, toEmbed } from '../../lib/chunk.ts';
import { hasColumn, sql, toVector } from '../../lib/db.ts';
import { denseSearch } from '../../lib/search.ts';

if (!(await hasColumn('chunks', 'context'))) {
  // context = the text we put in front of the chunk before embedding. From now on lib/ingest.ts fills it for new files too.
  await sql`alter table chunks add column context text`;
  if (await hasColumn('chunks', 'embedding_small')) await sql`update chunks set embedding_small = null`; // made from text only: out of date now
}

const [{ todo }] = await sql`select count(*)::int as todo from chunks where context is null`;
console.log(`Embedding ${todo} chunks again, with their header…`);
const started = performance.now();
let done = 0;
for (;;) {
  const rows = await sql`select c.id, c.heading, c.content, d.title from chunks c join documents d on d.id = c.document_id where c.context is null order by c.id limit 64`;
  if (!rows.length) break;
  const chunks = rows.map((r: { heading: string; content: string; title: string }) => ({ text: r.content, heading: r.heading, context: header(r.title, r.heading) }));
  const vectors = await embed(chunks.map(toEmbed));
  await sql.begin(async tx => {
    for (const [i, r] of rows.entries()) await tx`update chunks set context = ${chunks[i]!.context}, embedding = ${toVector(vectors[i]!)}::vector where id = ${r.id}`;
  });
  done += rows.length;
  if (done % 640 < 64 || rows.length < 64) console.log(`  ${done} of ${todo}  (${((performance.now() - started) / 1000).toFixed(0)} s)`);
}
const [example] = await sql`select context, content from chunks where content like 'The weekly team meeting is on Friday%' limit 1`;
if (example) console.log(`\nWhat we embed now:\n  ${toEmbed({ text: example.content, heading: '', context: example.context }).replace('\n\n', '\n  ')}\n`);

const question = 'When is the legal team\'s weekly meeting?';
console.log(`“${question}”`);
for (const [i, h] of (await denseSearch(question, { k: 3, tenant: 'simform' })).entries())
  console.log(`  ${i + 1}. ${h.content.includes('Friday 10:00') ? '✓' : ' '} ${h.score.toFixed(3)}  ${h.heading}`);
process.exit(0);
