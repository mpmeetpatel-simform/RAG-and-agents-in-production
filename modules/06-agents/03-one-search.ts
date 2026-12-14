// ③ Sam's question, with one search
// SimAI v3 searches once with the whole question, as Sam, and answers from the 5 closest pages. The answer needs 7.
//
// Needs: the Embedder and Postgres, started on the app's Setup page; ChatGPT for the answer.
// @manual Creates chapter 6's table in Postgres (schema ch06). Files embedded in chapter 5 are reused; only 3 new files are embedded.
import { needChat } from '../../lib/ai.ts';
import { covers, index, NEEDED, oneSearch, person, TODAY } from '../../lib/agentic.ts';

const question = process.argv.slice(2).join(' ') || 'Who on my team is off next week? Does it clash with the release?';

console.log('Chapter 5\'s files, plus Engineering\'s two pages and PeopleHub\'s leave list, into Postgres (schema ch06)…');
console.log(`${await index()} chunks, each with its file's list of who may open it. The leave list: managers and HR only.\n`);

const sam = person('sam')!;
console.log(`Today is ${TODAY}. Sam (${sam.team}, keys ${sam.keys.join(' ')}) asks: “${question}”\n`);
await needChat();
const { hits, text } = await oneSearch(question, sam);
console.log('SimAI v3 searches once, with the whole question, and reads the 5 closest pages:\n');
hits.forEach((h, i) => console.log(`  ${i + 1}  ${h.score.toFixed(2)}  ${`${h.path} › ${h.heading.split(' › ').at(-1)}`.padEnd(66)} ${covers(h).map(c => `✓ ${c}`).join(', ')}`));

const got = new Set(hits.flatMap(covers));
console.log(`\nA full answer needs ${NEEDED.length} pages. This search brought back ${got.size}:`);
for (const n of NEEDED) console.log(`  ${got.has(n.label) ? '✓' : '·'} ${n.label}`);
console.log(`\nThe answer Sam gets:\n${text}\n`);
console.log('One search can return only 5 pages, all picked for being close to the whole question at once.');
console.log('A person would look up the team first, then each name, then the release: each search depends on the last.');
process.exit(0);
