// A keyword index: BM25
// Build ParadeDB's BM25 index on the chunks, then search by exact words. Rare words like “4471” count most.
// @manual Builds a keyword index in Postgres.
import { hasIndex, sql } from '../../lib/db.ts';
import { keywordSearch } from '../../lib/search.ts';

if (!(await hasIndex('chunks_bm25'))) {
  await sql`create extension if not exists pg_search`; // ParadeDB's BM25, already in our Postgres image
  const t = performance.now();
  await sql`create index chunks_bm25 on chunks using bm25 (id, content, heading)`;
  console.log(`Built the BM25 index in ${(performance.now() - t).toFixed(0)} ms. It updates itself when chunks are added or deleted.\n`);
}

// How rare is each word? BM25 gives rare words more weight.
const words = ['how', 'fix', 'error', 'vpn', '4471'];
console.log('How many chunks contain each word:');
for (const w of words) {
  const [{ n }] = await sql`select count(*)::int as n from chunks where content ||| ${w} or heading ||| ${w}`;
  console.log(`  ${w.padEnd(6)} ${String(n).padStart(5)}`);
}

for (const question of ['How do I fix error E-4471?', 'How many vacation days do I get per year?']) {
  console.log(`\n“${question}”  (keyword search)`);
  const hits = await keywordSearch(question, { k: 3, tenant: 'simform' });
  if (!hits.length) console.log('  nothing');
  for (const h of hits) console.log(`  ${h.score.toFixed(1).padStart(5)}  ${h.heading}\n         ${h.content.slice(0, 90)}…`);
}
console.log('\nExact code: found first. “Vacation”: no Simform document uses that word (they say “annual leave”), so keywords find the wrong things.');
process.exit(0);
