// From position 6 to the top
// A question whose answer hybrid search puts just outside the top 5. Rerank the top 50 and see where it lands.
import { loadQuestions, rankOf } from '../../lib/eval.ts';
import { hybridSearch, rerank } from '../../lib/search.ts';

const q = (await loadQuestions()).find(q => q.q.startsWith('By what time do I have to tell my manager'))!;
const quotes = [q.quote, ...(q.also ?? [])];
const candidates = await hybridSearch(q.q, { k: 50, tenant: q.tenant });
const show = (list: typeof candidates) => list.slice(0, 7).map((h, i) => `  ${i + 1}. ${rankOf([h.content], quotes) === 0 ? '✓' : ' '} ${h.heading.slice(0, 70)}`).join('\n');

console.log(`“${q.q}”   (answer: ${q.answer})\n\nHybrid search:\n${show(candidates)}`);
const before = rankOf(candidates.map(h => h.content), quotes);
const t = performance.now();
const reranked = await rerank(q.q, candidates, 50);
const after = rankOf(reranked.map(h => h.content), quotes);
console.log(`\nAfter reranking 50 candidates (${((performance.now() - t) / 1000).toFixed(1)} s):\n${show(reranked)}`);
console.log(`\n✓ moved from position ${before === null ? '–' : before + 1} to ${after === null ? '–' : after + 1}. The LLM reads the top 5.`);
process.exit(0);
