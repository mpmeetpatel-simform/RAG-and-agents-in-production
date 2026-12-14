// ③ The filter goes inside the search
// As Aman: take the 5 nearest and throw away what he may not see (after), or let Qdrant only look at what he may see (inside).
// Same question, same store. Count what's left for the LLM to read.
//
// Needs: step 1 first, and the Embedder and Qdrant.
import { embedQuery } from '../../lib/ai.ts';
import { keysOf, maySee } from '../../lib/access.ts';
import { K, qdrantFilter, searchQdrant } from '../../lib/guard.ts';

const question = process.argv.slice(2).join(' ') || 'What is my salary?';
const keys = keysOf('aman')!;
const vector = await embedQuery(question);
const line = (h: { score: number; path: string; heading: string }, i: number, mark = '') =>
  console.log(`  ${i + 1}  ${h.score.toFixed(2)}  ${`${h.path} › ${h.heading.split(' › ').at(-1)}`.padEnd(70)} ${mark}`);

console.log(`Aman (${keys.join(', ')}) asks: “${question}”\n`);

const nearest = await searchQdrant(vector, null);
const kept = nearest.filter(h => maySee(keys, h.allowed));
console.log(`After: the ${K} nearest, then take away what Aman may not see.`);
nearest.forEach((h, i) => line(h, i, maySee(keys, h.allowed) ? '' : '✗ taken away'));
console.log(`  → ${kept.length} of ${K} left for the LLM.${kept.length < K ? ' Safe, but the search spent places on chunks he could never get.' : ''}\n`);

const inside = await searchQdrant(vector, keys);
console.log('Inside: the filter travels with the vector. Qdrant gets:');
console.log(`  "filter": ${JSON.stringify(qdrantFilter(keys))}`);
inside.forEach((h, i) => line(h, i));
console.log(`  → ${inside.length} of ${K}, every one Aman may see. ${inside.some(h => !maySee(keys, h.allowed)) ? '✗ something slipped through!' : '✓ nothing private.'}`);
console.log('\nThe catch: this filter lives in our code. Every search has to remember to send it (step 4).');
process.exit(0);
