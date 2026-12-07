// Score every setup
// Run the whole answer key through each way of searching you built: meaning only (chapter 4), words only and hybrid, hybrid + reranker.
// @manual Takes about two minutes: the full answer key, four times.
import { addToScoreboard, evaluate, printReport } from '../../lib/eval.ts';
import { search, type Mode } from '../../lib/search.ts';

const setups: [Mode, string, string][] = [
  ['dense', '4', 'By meaning (dense)'],
  ['keyword', '9', 'By exact words (BM25)'],
  ['hybrid', '9', 'Hybrid (dense + BM25, RRF)'],
  ['rerank', '9', 'Hybrid + reranker'],
];

console.log('                              recall@5   hit@1   MRR    p95');
let last;
for (const [mode, module, label] of setups) {
  const run = await evaluate(q => search(q.q, mode, { k: 10, tenant: q.tenant }), { quiet: true });
  const m = run.metrics;
  console.log(`${label.padEnd(28)}  ${m.recall5.toFixed(2).padStart(8)}   ${m.hit1.toFixed(2)}   ${m.mrr.toFixed(2)}   ${Math.round(m.p95ms)} ms`);
  await addToScoreboard(module, label, m);
  last = run;
}
printReport('hybrid + reranker (what the app uses)', last!);
console.log('\nEach row is one module\'s idea, measured on the same questions. The Results tab shows them all.');
process.exit(0);
