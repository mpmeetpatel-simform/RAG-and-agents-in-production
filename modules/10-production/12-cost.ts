// What each answer costs
// Count the tokens a question really sends, for each setup, and what a day of Simform's questions adds up to. No model calls: just counting.
import { buildPrompt, SYSTEM } from '../../lib/answer.ts';
import { tokens } from '../../lib/chunk.ts';
import { loadQuestions } from '../../lib/eval.ts';
import { search } from '../../lib/search.ts';

const questions = (await loadQuestions()).slice(0, 15);
const ANSWER = 80; // tokens the model writes, about two sentences
const setups = [
  { name: '5 chunks (what the app does)', k: 5, extraCalls: 0 },
  { name: '10 chunks', k: 10, extraCalls: 0 },
  { name: '3 chunks', k: 3, extraCalls: 0 },
  { name: '5 chunks + rewrite (1 extra call)', k: 5, extraCalls: 1 },
];
console.log(`Average over ${questions.length} answer-key questions:\n`);
console.log('setup                                   in    out  calls   per 1,000 questions');
for (const s of setups) {
  let input = 0;
  for (const q of questions) {
    const hits = await search(q.q, 'rerank', { k: s.k, tenant: q.tenant });
    input += tokens(SYSTEM) + tokens(buildPrompt(q.q, hits.map(h => ({ title: h.title, heading: h.heading, page: h.page, content: h.content }))));
  }
  const avgIn = Math.round(input / questions.length) + s.extraCalls * 150; // a rewrite prompt is ~150 tokens
  const out = ANSWER + s.extraCalls * 40;
  console.log(`${s.name.padEnd(38)} ${String(avgIn).padStart(5)} ${String(out).padStart(5)}  ${String(1 + s.extraCalls).padStart(4)}   ${((avgIn + out) * 1000).toLocaleString('en').padStart(10)} tokens`);
}
console.log(`
Where cost goes, and the levers:
- Input tokens: mostly the chunks. Fewer, shorter, deduplicated chunks (chapter 9's context budget) cut it most.
- Calls: every rewrite, HyDE, judge or agent step is another full call. Turn them on only where the answer key says they help.
- Repeats: the cache (step 03) answers a repeated question for zero model tokens.
- Model size: a small model for rewrites and routing, the big one only for the final answer.
Multiply by your provider's price per million tokens to get money; the shape stays the same.`);
process.exit(0);
