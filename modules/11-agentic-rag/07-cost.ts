// What the agent costs
// The same simple questions, plain pipeline vs. agent: time and LLM calls. Needs ChatGPT (sign in on the app's Setup page).
// @manual Many ChatGPT calls: takes a few minutes.
import { needChat } from '../../lib/ai.ts';
import { runAgent } from '../../lib/agent.ts';
import { answer } from '../../lib/answer.ts';
import { loadSheets } from '../../lib/sheets.ts';
import { search } from '../../lib/search.ts';

await needChat();
await loadSheets();
const questions = ['How many vacation days do I get per year?', 'What is the hotel limit in London?', 'How do I fix error E-4471?'];
console.log('question                                     plain          agent');
for (const q of questions) {
  let t = performance.now();
  await answer(q, await search(q, 'rerank', { k: 5, tenant: 'simform' }));
  const plain = performance.now() - t;
  t = performance.now();
  const { steps } = await runAgent(q);
  console.log(`${q.padEnd(44)} ${(plain / 1000).toFixed(1)} s, 1 call   ${((performance.now() - t) / 1000).toFixed(1)} s, ${steps} calls`);
}
console.log('\nFor simple questions the agent gives the same answer, slower. Use it when a question needs steps.');
process.exit(0);
