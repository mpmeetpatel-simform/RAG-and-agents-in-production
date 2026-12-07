// Streaming
// Print the answer word by word as it arrives, and time the first word: that's what users feel.
import { streamText } from 'ai';
import { chatModel, needChat } from '../../lib/ai.ts';
import { buildPrompt, SYSTEM } from '../../lib/answer.ts';
import { search } from '../../lib/search.ts';

const question = process.argv.slice(2).join(' ') || 'What should I do if I get a phishing email?';
const t0 = performance.now();
const step = (label: string) => console.log(`\x1b[2m${String(Math.round(performance.now() - t0)).padStart(5)} ms  ${label}\x1b[0m`);

step('searching…');
const hits = await search(question, 'dense', { k: 5 });
step(`found ${hits.length} chunks: ${hits.slice(0, 2).map(h => h.heading.split(' › ').at(-1)).join(', ')}…`);
await needChat();
const { model, account } = await chatModel();
step(`writing (ChatGPT account “${account}”)…\n`);

let first = 0;
const result = streamText({ model, system: SYSTEM, prompt: buildPrompt(question, hits) });
for await (const piece of result.textStream) {
  first ||= performance.now() - t0;
  process.stdout.write(piece);
}
console.log('\n');
step(`done · first word after ${Math.round(first)} ms`);
process.exit(0);
