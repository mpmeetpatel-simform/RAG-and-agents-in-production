// ⑤ Answer with sources
// Put the 5 chunks in the prompt, numbered [1]–[5], with the rules. The model answers, and each [n] points to a file.
//
// Needs: step 3 first, and ChatGPT signed in on the app's Setup page.
import { answer, buildPrompt, SYSTEM } from '../../lib/answer.ts';
import { needChat } from '../../lib/ai.ts';
import { retrieve } from '../../lib/rag.ts';

const question = process.argv.slice(2).join(' ') || 'How many vacation days do I get?';
const hits = await retrieve(question);
console.log('— the rules (system) —\n' + SYSTEM + '\n');
console.log('— sources + question (user) —\n' + buildPrompt(question, hits) + '\n');

await needChat();
const text = await answer(question, hits);
console.log('— the answer —\n' + text + '\n');
const cited = [...new Set([...text.matchAll(/\[(\d+)\]/g)].map(m => Number(m[1])))].sort();
for (const n of cited) {
  const h = hits[n - 1];
  console.log(h ? `[${n}] ${h.path} › ${h.heading}${h.page ? `, page ${h.page}` : ''}` : `[${n}] there is no source ${n}: a made-up citation`);
}
