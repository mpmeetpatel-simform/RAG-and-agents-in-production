// Does the query prefix help?
// Same questions, same passages. The only change: the question starts with “Instruct: … Query: …”.
import { addToScoreboard, evaluate, isMatch, loadQuestions } from '../../lib/eval.ts';
import { memoryIndex } from './memory-index.ts';

const index = await memoryIndex();
const questions = (await loadQuestions()).filter(q => index.passages.some(p => isMatch(p.content, q.quote)));

const before = await evaluate(q => index.search(q.q), { questions, quiet: true });
const after = await evaluate(q => index.search(q.q, { prefix: true }), { questions, quiet: true });

const row = (name: string, b: number, a: number) => console.log(`${name.padEnd(10)} ${b.toFixed(2)}  →  ${a.toFixed(2)}   ${a > b ? 'better' : a < b ? 'worse' : 'same'}`);
console.log('           plain     with prefix');
row('hit@1', before.metrics.hit1, after.metrics.hit1);
row('recall@5', before.metrics.recall5, after.metrics.recall5);
row('MRR', before.metrics.mrr, after.metrics.mrr);

await addToScoreboard('10', `+ query prefix (${questions.length} q)`, after.metrics);

const better = after.metrics.mrr > before.metrics.mrr + 0.01;
console.log(better
  ? '\nIt helps on our documents. Keep it: set QUERY_PREFIX=on in .env.'
  : '\nIt does not help on our documents, even though the model card recommends it. Leave QUERY_PREFIX=off.\nThat is the point of an answer key: we keep what the numbers support, not what sounds right.');
