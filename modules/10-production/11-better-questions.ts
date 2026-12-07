// Which ones are worth it?
// Run the answer key with multi-query and HyDE (one extra LLM call per question each), and compare with plain hybrid + reranker.
// @manual Takes a few minutes: extra ChatGPT calls for every test question.
import { needChat } from '../../lib/ai.ts';
import { addToScoreboard, evaluate, type Result } from '../../lib/eval.ts';
import { hyde, multiQuery, searchAll } from '../../lib/questions.ts';
import { search } from '../../lib/search.ts';

await needChat();
const setups = {
  'hybrid + reranker': (q: string, tenant: string) => search(q, 'rerank', { k: 10, tenant }),
  '+ multi-query': async (q: string, tenant: string) => searchAll(await multiQuery(q), 'rerank', { k: 10, tenant }),
  '+ HyDE': async (q: string, tenant: string) => searchAll([q, await hyde(q)], 'rerank', { k: 10, tenant }),
};
const recall = (rs: Result[]) => (rs.filter(r => r.rank !== null && r.rank < 5).length / Math.max(1, rs.length)).toFixed(2);
console.log('                     recall@5   hit@1   synonym q.   p95');
for (const [name, find] of Object.entries(setups)) {
  const run = await evaluate(q => find(q.q, q.tenant), { quiet: true });
  const synonyms = run.results.filter(r => r.question.tags.includes('synonym'));
  console.log(`${name.padEnd(20)} ${run.metrics.recall5.toFixed(2).padStart(8)}   ${run.metrics.hit1.toFixed(2)}   ${recall(synonyms).padStart(10)}   ${(run.metrics.p95ms / 1000).toFixed(1)} s`);
  if (name !== 'hybrid + reranker') await addToScoreboard('10', `Hybrid + reranker ${name}`, run.metrics);
}
console.log('\nKeep a technique only if it wins enough to pay for its extra LLM call. The app uses rewriting (for follow-ups) only.');
process.exit(0);
