// Search with SQL
// Embed the question, then let Postgres sort every chunk by cosine distance.
import { embedQuery } from '../../lib/ai.ts';
import { sql, toVector } from '../../lib/db.ts';

const question = process.argv.slice(2).join(' ') || 'How many vacation days do I get?';
const v = toVector(await embedQuery(question));

const started = performance.now();
const hits = await sql`
  select d.title, c.heading, c.page, c.content, 1 - (c.embedding <=> ${v}::vector) as score
  from chunks c join documents d on d.id = c.document_id
  order by c.embedding <=> ${v}::vector
  limit 5`;
const ms = performance.now() - started;

console.log(`“${question}”\n`);
for (const h of hits) console.log(`${h.score.toFixed(3)}  ${h.heading}${h.page ? ` (p.${h.page})` : ''}\n       ${h.content.slice(0, 110)}…\n`);
const [{ n }] = await sql`select count(*)::int as n from chunks`;
console.log(`Compared against ${n} chunks in ${ms.toFixed(0)} ms. Try your own: node modules/04-basic-rag/10-search.ts what is the dress code`);
process.exit(0);
