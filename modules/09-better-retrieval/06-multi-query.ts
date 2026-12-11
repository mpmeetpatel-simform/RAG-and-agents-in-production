// Several ways to ask
// The LLM writes three other ways to ask the question; we search for each and merge the lists.
import { needChat } from '../../lib/ai.ts';
import { multiQuery, searchAll } from '../../lib/questions.ts';
import { search } from '../../lib/search.ts';

await needChat();
const question = process.argv.slice(2).join(' ') || 'What is the training budget?';
const isAnswer = (text: string) => /per year to spend on learning/i.test(text);
const show = (hits: { heading: string; content: string }[]) => hits.map((h, i) => `  ${i + 1}. ${isAnswer(h.content) ? '✓' : ' '} ${h.heading}`).join('\n');

console.log(`“${question}”\n\nOne search (dense):\n${show(await search(question, 'dense', { k: 5, tenant: 'simform' }))}`);
const queries = await multiQuery(question);
console.log(`\nThe LLM's versions:\n${queries.slice(1).map(q => `  - ${q}`).join('\n')}`);
console.log(`\nAll ${queries.length} searched, merged with RRF:\n${show(await searchAll(queries, 'dense', { k: 5, tenant: 'simform' }))}`);
console.log('\n✓ = the chunk with the answer (it says “learning”, not “training”).');
process.exit(0);
