// Five copies of the same answer: MMR
// When the top results all say the same thing, the model reads one fact five times. Maximal Marginal Relevance trades a little relevance for variety.
import { sql } from '../../lib/db.ts';
import { cosine } from '../../lib/math.ts';
import { embedQuery } from '../../lib/ai.ts';
import { hybridSearch, type Hit } from '../../lib/search.ts';

const question = process.argv.slice(2).join(' ') || 'When are team meetings?';
const q = await embedQuery(question);
const candidates = await hybridSearch(question, { k: 20, tenant: 'acme' });
const rows = await sql`select id, embedding::text as v from chunks where id = any(${sql.array(candidates.map(c => c.id), 'int8')})`;
const vec = new Map<number, number[]>(rows.map((r: { id: string | number; v: string }) => [Number(r.id), JSON.parse(r.v)]));
const V = (h: Hit) => vec.get(Number(h.id))!;

/** MMR: pick one at a time. Each pick = λ × (how close to the question) − (1−λ) × (how close to what's already picked). */
function mmr(hits: Hit[], k: number, lambda: number) {
  const picked: Hit[] = [], left = [...hits];
  while (picked.length < k && left.length) {
    let best = 0, bestScore = -Infinity;
    left.forEach((h, i) => {
      const relevance = cosine(q, V(h));
      const sameAsPicked = picked.length ? Math.max(...picked.map(p => cosine(V(p), V(h)))) : 0;
      const score = lambda * relevance - (1 - lambda) * sameAsPicked;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    picked.push(left.splice(best, 1)[0]!);
  }
  return picked;
}
// How alike the 5 are: the average cosine between every pair. 1 = five copies.
const alike = (hs: Hit[]) => { const s: number[] = []; hs.forEach((a, i) => hs.slice(i + 1).forEach(b => s.push(cosine(V(a), V(b))))); return s.reduce((x, y) => x + y, 0) / s.length; };
const show = (name: string, hs: Hit[]) => {
  console.log(`\n${name}   (how alike: ${alike(hs).toFixed(2)})`);
  for (const h of hs) console.log(`  ${h.path.split('/').slice(-2).join('/').padEnd(44)} ${h.heading.split(' › ').pop()}`);
};
console.log(`Question: ${question}  (20 candidates from hybrid search)`);
show('Top 5 by relevance only', candidates.slice(0, 5));
for (const lambda of [0.7, 0.5]) show(`MMR, λ = ${lambda}`, mmr(candidates, 5, lambda));
console.log(`
λ = 1 is plain relevance. Lower λ pushes look-alikes down and lets other documents in;
too low, and chunks that don't answer the question get in. Pick λ with the answer key, not by eye.
Use it for broad questions (“what are the meetings?”). For a precise question, the copies may all be right: keep λ high.`);
process.exit(0);
