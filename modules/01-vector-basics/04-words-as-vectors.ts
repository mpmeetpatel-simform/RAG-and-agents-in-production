// Words as vectors, and how close they are
// Score words on a few named scales, then compare their vectors with cosine: “vacation” lands next to “leave”, with no letters in common.
// Needs nothing: runs on Node alone. The scores are a hand-made toy; the real sizes are printed at the end.
import { cosine, nearest, QWEN_NUMBERS, QWEN_TOKENS, SCALES, SCORED } from '../../lib/vectors.ts';

// 1. Each word gets a score from 0 to 1 on each scale. Its row of scores is its vector.
console.log(`word       ${SCALES.map(d => d.padEnd(15)).join('')}`);
for (const [w, row] of SCORED) console.log(`${w.trim().padEnd(10)} ${row.map(x => x.toFixed(2).padEnd(15)).join('')}`);
console.log('(Scored by hand, so you can read the columns.)');

// 2. Cosine: the angle between two vectors. 1 = same direction, 0 = nothing in common.
const row = (w: string) => SCORED.find(([x]) => x.trim() === w)![1];
console.log('\ncosine(vacation, leave)   =', cosine(row('vacation'), row('leave')).toFixed(2));
console.log('cosine(vacation, parking) =', cosine(row('vacation'), row('parking')).toFixed(2));

// 3. Rank every word by how close it is to "vacation".
console.log('\nClosest to “vacation”:');
for (const { word, cosine: c } of nearest(SCORED, ' vacation')) console.log(`  ${word.trim().padEnd(9)} ${'█'.repeat(Math.round(Math.max(0, c) * 30)).padEnd(31)}${c.toFixed(2)}`);

// 4. Why real models don't score by hand.
console.log(`\nA real model has ${QWEN_TOKENS.toLocaleString('en')} tokens × ${QWEN_NUMBERS.toLocaleString('en')} numbers = ${(QWEN_TOKENS * QWEN_NUMBERS).toLocaleString('en')} scores.`);
console.log('Nobody could fill that in. Instead, training reads billions of words and sets every number, so words used in the same places end up close.');
console.log('Those columns have no names. Chapter 2 opens one of these tables inside an LLM.');
