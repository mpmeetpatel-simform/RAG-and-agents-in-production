// The reranker says yes or no
// Give the reranker one question and a few chunks, and see how sure it is that each one answers it.
import { hybridSearch, relevance } from '../../lib/search.ts';

const question = process.argv.slice(2).join(' ') || 'How do I fix error E-4471?';
const hits = await hybridSearch(question, { k: 6, tenant: 'simform' });
console.log(`“${question}”\n\nThe reranker reads the question and each chunk together. Its score: how sure it is the answer is “yes”.\n`);
for (const h of hits) {
  const t = performance.now();
  const yes = await relevance(question, `${h.heading}\n${h.content}`);
  console.log(`  yes ${yes.toFixed(2)}  ${'█'.repeat(Math.round(yes * 20)).padEnd(20, '·')}  ${h.heading.slice(0, 55)}  (${(performance.now() - t).toFixed(0)} ms)`);
}
console.log('\nEach chunk is one call to a small LLM. Fast enough for 50, far too slow for every chunk in the database.');
process.exit(0);
