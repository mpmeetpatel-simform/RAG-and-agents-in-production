// With a real model: its tokenizer
// Step 02 cut text into tokens with a small tokenizer. Ask a real one (151,936 tokens) how it cuts the same sentences, and check the “4 characters per token” rule.
// Needs the small local model (Qwen3-0.6B): start “Small LLM” on the Setup page.
import { readFile } from 'node:fs/promises';
import { tokens } from '../../lib/chunk.ts';

const server = process.env.NEXT_URL ?? 'http://localhost:8084';
const tokenize = async (content: string): Promise<number[]> =>
  (await (await fetch(`${server}/tokenize`, { method: 'POST', body: JSON.stringify({ content }) })).json()).tokens;
const detokenize = async (id: number): Promise<string> =>
  (await (await fetch(`${server}/detokenize`, { method: 'POST', body: JSON.stringify({ tokens: [id] }) })).json()).content;

const sentence = 'How many vacation days do I get? You can self-certify for 3 days.';
const ids = await tokenize(sentence);
const pieces = await Promise.all(ids.map(detokenize));
console.log(`"${sentence}"\n→ ${ids.length} tokens: ${pieces.map(p => `[${p}]`).join('')}\n`);

console.log('text                                 chars  real  estimate (chars/4)');
const handbook = await readFile('data/docs/simform/travel-policy.md', 'utf8');
for (const text of ['Hello', 'Parental leave is 12 weeks.', 'Error E-4471: printer queue stalled', handbook]) {
  const label = text.length > 35 ? 'travel-policy.md (whole file)' : text;
  console.log(`${label.padEnd(36)} ${String(text.length).padStart(5)} ${String((await tokenize(text)).length).padStart(5)} ${String(tokens(text)).padStart(5)}`);
}
console.log('\nThe estimate is close enough for sizing chunks, and needs no model.');
