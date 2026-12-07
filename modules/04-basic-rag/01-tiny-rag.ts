// A tiny RAG
// Give the top 3 sentences to a chat model and get an answer. The whole idea in about 30 lines.
//
// Needs: a ChatGPT account, signed in on the app's Setup page.
import { chat, embed, needChat } from '../../lib/ai.ts';
import { cosine } from '../../lib/math.ts';
import { SENTENCES } from '../03-vectors-and-similarity/sentences.ts';

const question = process.argv[2] ?? 'How many vacation days do I get, and can I keep the ones I don’t use?';

// Retrieval: find the 3 closest sentences.
const started = performance.now();
const vectors = await embed(SENTENCES);
const [q] = await embed([question]);
const top3 = SENTENCES.map((text, i) => ({ text, score: cosine(q!, vectors[i]!) }))
  .sort((a, b) => b.score - a.score)
  .slice(0, 3);
const searchMs = Math.round(performance.now() - started);

// Generation: the chat model answers using only those sentences.
const prompt = `Answer the question using only these facts:
${top3.map(t => `- ${t.text}`).join('\n')}

Question: ${question}`;
const t = performance.now();
await needChat();
const reply = await chat(prompt);

console.log(`question: "${question}"\n`);
console.log('facts given to the model:');
top3.forEach(t => console.log(`  - ${t.text}`));
console.log(`\nanswer: ${reply}\n`);
console.log(`search ${searchMs} ms · answer ${((performance.now() - t) / 1000).toFixed(1)} s`);
