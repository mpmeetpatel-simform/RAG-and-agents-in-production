// Citations
// Map every [n] in the answer back to its file, heading and page. That's what the app shows as sources.
import { answer } from '../../lib/answer.ts';
import { search } from '../../lib/search.ts';
import { needChat } from '../../lib/ai.ts';

const question = process.argv.slice(2).join(' ') || 'What do I get when I become a parent, and how do I ask for it?';
const hits = await search(question, 'dense', { k: 5 });
await needChat();
const text = await answer(question, hits);
console.log(`${question}\n\n${text}\n`);

const cited = [...new Set([...text.matchAll(/\[(\d+)\]/g)].map(m => Number(m[1])))].sort();
if (!cited.length) console.log('No citations at all: the model may have answered from memory. Look at the prompt.');
for (const n of cited) {
  const h = hits[n - 1];
  console.log(h ? `[${n}] ${h.path} › ${h.heading}${h.page ? `, page ${h.page}` : ''}` : `[${n}] ← there is no source ${n}: a made-up citation!`);
}
const unused = hits.map((_, i) => i + 1).filter(n => !cited.includes(n));
if (unused.length) console.log(`\nSources not used: ${unused.join(', ')}. Normal: search returns 5, the answer usually needs 1 or 2.`);
process.exit(0);
