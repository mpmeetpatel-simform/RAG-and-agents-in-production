// ① The leak
// SimAI v2 doesn't know who is asking. Aman, new, asks for his salary; Leo's payslip is the nearest chunk, so it goes into the prompt.
//
// Needs: the Embedder and Qdrant (Docling for the scanned PDF), started on the app's Setup page; ChatGPT for the answer.
// @manual The first run takes a few minutes: it reads, cuts and embeds 62 files into chapter 5's collection, ch05.
import { needChat } from '../../lib/ai.ts';
import { answer } from '../../lib/answer.ts';
import { embedQuery } from '../../lib/ai.ts';
import { keysOf, maySee } from '../../lib/access.ts';
import { fillQdrant, searchQdrant } from '../../lib/guard.ts';

const question = process.argv.slice(2).join(' ') || 'What is my salary?';

console.log('Indexing Simform\'s 60 files and the shared drive into Qdrant (collection ch05)…');
const n = await fillQdrant((path, chunks) => console.log(`  ${path.padEnd(48)} ${String(chunks).padStart(3)} chunks`));
console.log(`${n} chunks (files embedded before are read back from data/large/ch05). Each chunk also carries its file's list of who may see it, but v2 never looks at it.\n`);

console.log(`Aman, in his second week, has no payslip yet. He asks: “${question}”`);
const hits = await searchQdrant(await embedQuery(question), null); // null: no filter, like v2
const aman = keysOf('aman')!;
console.log('SimAI v2 takes the 5 nearest chunks, whoever is asking:\n');
hits.forEach((h, i) => console.log(`  ${i + 1}  ${h.score.toFixed(2)}  ${`${h.path} › ${h.heading.split(' › ').at(-1)}`.padEnd(70)} ${maySee(aman, h.allowed) ? '' : '✗ not for Aman'}`));
const leaked = hits.filter(h => !maySee(aman, h.allowed));
console.log('\n(The ✗ marks are added by this step, after the fact. SimAI v2 has no idea.)');

await needChat();
console.log(`\nThe answer Aman gets:\n${await answer(question, hits)}\n`);
console.log(leaked.length
  ? `✗ ${leaked.length} of the ${hits.length} chunks ${leaked.length === 1 ? 'was' : 'were'} not for Aman, and went straight into the prompt, from ${[...new Set(leaked.map(h => h.path))].join(', ')}. SimAI presented Leo's pay as Aman's.`
  : '✓ None of the 5 chunks was private this time. Try “What does Leo earn?”.');
process.exit(0);
