// Two questions in one
// Split a message that asks two things, search each part, and give the LLM chunks for both.
import { needChat } from '../../lib/ai.ts';
import { searchEachPart, split } from '../../lib/questions.ts';
import { search } from '../../lib/search.ts';

await needChat();
const question = process.argv.slice(2).join(' ') || 'How many vacation days do I get, and is there a budget for a desk at home?';
const show = (hits: { heading: string }[]) => hits.map((h, i) => `  ${i + 1}. ${h.heading}`).join('\n');

console.log(`“${question}”\n\nOne search:\n${show(await search(question, 'rerank', { k: 5, tenant: 'simform' }))}`);
const parts = await split(question);
console.log(`\nSplit by the LLM:\n${parts.map(p => `  - ${p}`).join('\n')}`);
console.log(`\nEach part searched, places shared between them:\n${show(await searchEachPart(parts, 'rerank', { k: 6, tenant: 'simform' }))}`);
console.log('\nOne search leans towards whichever part matches best. Split, every part gets its own chunks.');
process.exit(0);
