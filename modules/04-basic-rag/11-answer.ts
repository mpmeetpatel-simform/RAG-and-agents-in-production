// The first answer
// Search, put the top 5 chunks into a prompt, and ask the LLM. Print the prompt too, so nothing is hidden.
import { answer, buildPrompt, SYSTEM } from '../../lib/answer.ts';
import { search } from '../../lib/search.ts';
import { needChat } from '../../lib/ai.ts';

const question = process.argv.slice(2).join(' ') || 'How many vacation days do I get?';
const hits = await search(question, 'dense', { k: 5 });

console.log('— system prompt —\n' + SYSTEM + '\n');
console.log('— user prompt —\n' + buildPrompt(question, hits) + '\n');
const started = performance.now();
await needChat();
console.log('— answer —\n' + (await answer(question, hits)));
console.log(`\n(${((performance.now() - started) / 1000).toFixed(1)} s)`);
process.exit(0);
