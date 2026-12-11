// Fit the context: fewer, better tokens
// The reranker gives 10 good chunks. Drop weak ones, drop repeats, stop at a token budget, and put the best where the model reads best.
import { tokens } from '../../lib/chunk.ts';
import { cosine } from '../../lib/math.ts';
import { embed } from '../../lib/ai.ts';
import { search } from '../../lib/search.ts';

const question = process.argv.slice(2).join(' ') || 'What can I expense when I travel for work?';
const BUDGET = 100, MIN_SCORE = 0.2, SAME = 0.95; // tokens (Simform's chunks are tiny; with ~300-token chunks a real budget is ~1,500), reranker score (0–1), cosine above which two chunks say the same

const hits = await search(question, 'rerank', { k: 10, tenant: 'simform' });
const count = (hs: typeof hits) => hs.reduce((n, h) => n + tokens(h.content), 0);
console.log(`Question: ${question}\n\nReranked top 10: ${count(hits)} tokens`);
for (const h of hits) console.log(`  ${Number(h.score).toFixed(2)}  ${String(tokens(h.content)).padStart(4)} tok  ${h.path.split('/').pop()} › ${h.heading.split(' › ').pop()}`);

// 1. Drop chunks the reranker thinks don't answer it.
const strong = hits.filter(h => Number(h.score) >= MIN_SCORE);
// 2. Drop near-copies (same text in two files, or overlapping chunks).
const vectors = await embed(strong.map(h => h.content));
const unique = strong.filter((_, i) => !vectors.slice(0, i).some(v => cosine(v, vectors[i]!) > SAME));
// 3. Stop at the budget, best first.
const kept: typeof hits = [];
for (const h of unique) if (count(kept) + tokens(h.content) <= BUDGET) kept.push(h);
// 4. Models read the start and end of a long prompt best (“lost in the middle”): best first, second-best last.
const ordered = kept.length > 2 ? [kept[0]!, ...kept.slice(2), kept[1]!] : kept;

console.log(`
1. score ≥ ${MIN_SCORE}:       ${strong.length} chunks, ${count(strong)} tokens
2. no near-copies:   ${unique.length} chunks, ${count(unique)} tokens
3. budget ${BUDGET}:        ${kept.length} chunks, ${count(kept)} tokens
4. order:            ${ordered.map(h => h.heading.split(' › ').pop()).join(' · ')}

From ${count(hits)} to ${count(ordered)} tokens: cheaper, faster, and less noise for the model to be distracted by.
Check it with the answer key before you keep it: a budget too tight drops the answer.`);
process.exit(0);
