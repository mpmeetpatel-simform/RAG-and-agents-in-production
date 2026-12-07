// A smaller model
// Embed every chunk again with Qwen3-Embedding-0.6B (1,024 numbers), into a second column, and compare with the 4B model.
// @manual Takes a long time: embeds every chunk again with a second model.
import { embed, EMBED_MODEL, EMBED_MODEL_SMALL, embedQuery } from '../../lib/ai.ts';
import { addToBenchmarks, fmt, stats } from '../../lib/bench.ts';
import { sql, toVector } from '../../lib/db.ts';
import { denseSearch } from '../../lib/search.ts';

const up = await fetch(`${process.env.EMBED_URL_SMALL ?? 'http://localhost:8083/v1'}/models`).then(r => r.ok, () => false);
if (!up) { console.log('The small embedder is not running. Start it on the app\'s Setup page.'); process.exit(1); }

await sql`alter table chunks add column if not exists embedding_small vector(1024)`;
// Fill it in batches. Safe to stop and run again: it continues where it left off.
const [{ todo }] = await sql`select count(*)::int as todo from chunks where embedding_small is null`;
const started = performance.now();
let done = 0;
for (;;) {
  const rows = await sql`select id, content from chunks where embedding_small is null order by id limit 256`;
  if (!rows.length) break;
  const vectors = await embed(rows.map((r: { content: string }) => r.content), EMBED_MODEL_SMALL);
  await sql.begin(async tx => { for (const [i, r] of rows.entries()) await tx`update chunks set embedding_small = ${toVector(vectors[i]!)}::vector where id = ${r.id}`; });
  done += rows.length;
  console.log(`  ${done}/${todo} chunks embedded with the small model (${(done / ((performance.now() - started) / 1000)).toFixed(0)} chunks/s)`);
}

const qs = ['How many vacation days do I get?', 'How is overtime paid?', 'Who approves travel?'];
for (const [label, model] of [['4B', EMBED_MODEL], ['0.6B', EMBED_MODEL_SMALL]] as const) {
  const ms: number[] = [];
  for (let i = 0; i < 30; i++) { const t = performance.now(); await embedQuery(qs[i % 3]!, model); ms.push(performance.now() - t); }
  const s = stats(ms.slice(5));
  console.log(`\nEmbedding a question with ${label}: p50 ${fmt(s.p50)}, p95 ${fmt(s.p95)}`);
  await addToBenchmarks('8', 'search: embed question', model, s);
}
// The same three questions, the top result from each model.
for (const q of qs) {
  console.log(`\n“${q}”`);
  for (const [label, model] of [['4B  ', EMBED_MODEL], ['0.6B', EMBED_MODEL_SMALL]] as const) {
    const [top] = await denseSearch(q, { k: 1, model });
    console.log(`  ${label}  ${top ? `${top.score.toFixed(2)}  ${top.heading}` : '–'}`);
  }
}
console.log(`
The new vectors went into a second column, so search kept using the old one the whole time: no downtime.
If the new model wins on the answer key, switch in one transaction (searches before use the old column, after use the new):

   begin;
     alter table chunks rename column embedding to embedding_old;
     alter table chunks rename column embedding_small to embedding;
     -- then rebuild the index on the new column and set EMBED_MODEL in .env
   commit;

Keep embedding_old for a week, so switching back is one more rename. We don't switch here: the 4B model scores higher.`);
process.exit(0);
