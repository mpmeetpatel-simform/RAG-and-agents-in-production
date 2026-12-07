// Three ways to measure “close”
// Dot product, cosine and Euclidean distance, by hand on tiny 2-number vectors, then on real 2,560-number ones.
import { embed } from '../../lib/ai.ts';
import { cosine, dot, euclidean, length, normalize } from '../../lib/math.ts';

// 1. Tiny vectors you can check on paper. c points the same way as a, but is twice as long.
const a = [3, 4], b = [4, 3], c = [6, 8];
const row = (name: string, x: number[], y: number[]) =>
  console.log(`${name.padEnd(8)} dot ${dot(x, y).toFixed(2).padStart(6)}   cosine ${cosine(x, y).toFixed(2)}   euclidean ${euclidean(x, y).toFixed(2).padStart(5)}`);
console.log('a = [3, 4]   b = [4, 3]   c = [6, 8] (same direction as a, twice as long)\n');
row('a · b', a, b);
row('a · c', a, c);
console.log(`
- dot:       3×4 + 4×3 = 24 for a·b, but 3×6 + 4×8 = 50 for a·c. Length counts: longer looks “closer”.
- cosine:    a and c point the same way → 1.00. Length doesn't count, only direction.
- euclidean: a and c are 5 apart, a and b only 1.41. It measures the gap between the tips.`);

// 2. Make every vector length 1 (normalize). Now the three measures always agree on the order.
const [na, nb, nc] = [a, b, c].map(normalize);
console.log('\nAfter normalizing (every arrow is length 1):');
row('a · b', na!, nb!);
row('a · c', na!, nc!);
console.log('Now dot = cosine, and a smaller Euclidean distance always means a bigger cosine. Same ranking.');

// 3. Real vectors from our embedding model.
const texts = ['How many vacation days do I get?', 'Full-time staff get 25 days of annual leave a year.', 'Parking spaces are first come, first served.'];
const [q, leave, parking] = await embed(texts);
console.log(`\nReal vectors: ${q!.length.toLocaleString('en')} numbers each. Lengths: ${[q, leave, parking].map(v => length(v!).toFixed(3)).join(', ')} (the model already normalizes).`);
for (const [name, v] of [['annual leave', leave], ['parking', parking]] as const)
  console.log(`  question vs ${name.padEnd(13)} dot ${dot(q!, v!).toFixed(3)}   cosine ${cosine(q!, v!).toFixed(3)}   euclidean ${euclidean(q!, v!).toFixed(3)}`);
console.log('\nAll three pick “annual leave”. We use cosine: it means the same thing whatever the model does with length.');
process.exit(0);
