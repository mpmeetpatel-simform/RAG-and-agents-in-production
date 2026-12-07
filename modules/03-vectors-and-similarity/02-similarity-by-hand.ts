// Similarity by hand
// Write cosine similarity yourself in a few lines, no library, and compare some pairs.
import { embed } from '../../lib/ai.ts';

// Cosine similarity: how much two arrows point the same way.
//   dot(a, b)  = multiply the numbers pair by pair and add them up
//   length(a)  = how long the arrow is
function cosine(a: number[], b: number[]) {
  let dot = 0, lengthA = 0, lengthB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    lengthA += a[i]! * a[i]!;
    lengthB += b[i]! * b[i]!;
  }
  return dot / (Math.sqrt(lengthA) * Math.sqrt(lengthB));
}

const pairs = [
  ['vacation days', 'annual leave'],
  ['vacation days', 'sick leave'],
  ['vacation days', 'parking rules'],
  ['sick note', "doctor's certificate"],
  ['work from home', 'remote work policy'],
  ['work from home', 'canteen menu'],
];

// Embed every distinct text once.
const texts = [...new Set(pairs.flat())];
const vectors = new Map(texts.map((t, i) => [t, [] as number[]]));
(await embed(texts)).forEach((v, i) => vectors.set(texts[i]!, v));

console.log('pair'.padEnd(42) + 'cosine');
for (const [a, b] of pairs) {
  const score = cosine(vectors.get(a!)!, vectors.get(b!)!);
  console.log(`${a} · ${b}`.padEnd(42) + score.toFixed(2));
}
console.log('\nRelated pairs score higher than unrelated ones. The exact numbers depend on the model.');
