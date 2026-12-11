// Context: attention, by hand
// A token's vector alone doesn't know its sentence. Attention lets each token look back at the earlier ones. Work it out for “he”.
// Needs nothing: runs on Node alone. The vectors are a hand-made toy; the maths is the real formula.
import { attention, dot, SENTENCE } from '../../lib/tiny.ts';

const i = SENTENCE.indexOf(' he');
const { query, keys, scores, weights } = attention(i);
const show = (t: string) => `“${t.trim()}”`;

console.log(`Sentence: ${SENTENCE.join('')}`);
console.log(`Who is ${show(SENTENCE[i]!)}? The token can only find out by looking at the tokens before it.\n`);
console.log(`Each token has a query (what it's looking for) and a key (what it offers). Toy columns: [is a person, is an amount].`);
console.log(`query of ${show(SENTENCE[i]!)}: [${query.join(', ')}]\n`);

// 1. Score: dot product of the query with each key, divided by √(vector size) to keep the numbers in range.
// 2. Softmax: turn the scores into weights that add up to 1.
console.log('token      key          score = dot ÷ √2    weight');
keys.forEach((k, j) => console.log(`${show(SENTENCE[j]!).padEnd(10)} [${k.join(', ')}]`.padEnd(24) + `${dot(query, k).toFixed(2)} ÷ 1.41 = ${scores[j]!.toFixed(2)}`.padEnd(20) + `${(weights[j]! * 100).toFixed(0).padStart(3)}% ${'█'.repeat(Math.round(weights[j]! * 30))}`));

// 3. The token's new vector is a mix of the others' (value) vectors, in those proportions.
const best = weights.indexOf(Math.max(...weights));
console.log(`\n${show(SENTENCE[i]!)} takes ${(weights[best]! * 100).toFixed(0)}% of its new vector from ${show(SENTENCE[best]!)}. After this step, “he” carries “Leo” in it.`);
console.log('\nQwen3-0.6B does this in 28 layers, with 16 attention heads per layer, each looking for something different');
console.log('(numbers from its published config). It never looks forward: a token sees only what came before it.');
