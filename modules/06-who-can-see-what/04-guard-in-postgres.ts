// ④ A guard inside the database
// The same chunks in Postgres, with Row-Level Security. Then the code “forgets” its WHERE: logged in as rag the payslip comes back; as simai_chat it doesn't.
//
// Needs: step 1 first (it embeds the files), the Embedder and Postgres.
// @manual Creates chapter 6's tables in Postgres (schema ch06) and the simai_chat login.
import { embedQuery } from '../../lib/ai.ts';
import { keysOf, maySee } from '../../lib/access.ts';
import { fillPostgres, searchPostgres, searchSql, SETUP, type ConnectAs } from '../../lib/guard.ts';

const question = process.argv.slice(2).join(' ') || 'What does Leo earn?';

console.log('The table, and its guard:\n');
for (const s of SETUP) console.log(s.replace(/^/gm, '  ') + ';');
const n = await fillPostgres();
console.log(`\n${n} chunks copied in, each with its \`allowed\` list. The chat logs in as simai_chat, which may only read.\n`);

const keys = keysOf('aman')!, vector = await embedQuery(question);
console.log(`Aman asks: “${question}”. The code forgot its WHERE, so it sends:\n`);
console.log(searchSql(false).replace(/^/gm, '  ') + '\n');

for (const as of ['rag', 'simai_chat'] as ConnectAs[]) {
  const hits = await searchPostgres(vector, keys, { filter: false, as });
  const leaked = hits.filter(h => !maySee(keys, h.allowed));
  console.log(`Logged in as ${as}${as === 'rag' ? ' (the superuser the container made)' : ' (the chat\'s own login)'}:`);
  hits.forEach((h, i) => console.log(`  ${i + 1}  ${h.score.toFixed(2)}  ${`${h.path} › ${h.heading.split(' › ').at(-1)}`.padEnd(70)} ${maySee(keys, h.allowed) ? '' : '✗ LEAK'}`));
  console.log(leaked.length ? `  → ${leaked.length} leak${leaked.length > 1 ? 's' : ''}. A superuser skips every row rule, so the guard waves it through.\n` : '  → no leaks. The database added the rule itself.\n');
}

const nobody = await searchPostgres(vector, [], { filter: false, as: 'simai_chat' });
console.log(`And with no keys at all (a bug that forgot to set them): ${nobody.length} rows. Missing keys means nothing, never everything.`);
process.exit(0);
