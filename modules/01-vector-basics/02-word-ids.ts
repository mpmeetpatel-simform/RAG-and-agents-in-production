// Words → numbers: two first tries
// A computer only does arithmetic. Give each word a number, then a list of numbers, and see why neither captures meaning.
// Needs nothing: runs on Node alone.
import { idGap, idOf, oneHot, shared, WORDS } from '../../lib/vectors.ts';

// 1. Try 1: a word list. Each word's number is its place in the list.
console.log('Try 1: give each word a number (its place in an alphabetical word list)');
WORDS.forEach((w, i) => console.log(`  ${String(i).padStart(2)}  ${w}`));

// If numbers carried meaning, close numbers would mean close words. Check.
console.log(`\n“vacation” is ${idOf('vacation')}. How far is it from…`);
for (const w of ['salary', 'leave', 'holiday']) console.log(`  ${w.padEnd(9)} ${idOf(w)}  →  ${idGap('vacation', w)} apart`);
console.log('By these numbers, “vacation” is closer to “salary” than to “leave”. The order is just the alphabet: it means nothing.');

// 2. Try 2: one column per word, a single 1 in the word's own column ("one-hot").
console.log(`\nTry 2: a list of ${WORDS.length} numbers per word, one column per word (“one-hot”)`);
console.log(`  ${''.padEnd(9)} ${WORDS.map(w => w.slice(0, 4).padEnd(5)).join('')}`);
for (const w of WORDS) console.log(`  ${w.padEnd(9)} ${oneHot(w).map(x => String(x).padEnd(5)).join('')}`);

// 3. Do "vacation" and "leave" share anything? No two words ever do.
console.log('\nColumns in common:');
for (const w of ['leave', 'holiday', 'parking']) console.log(`  vacation & ${w.padEnd(8)} ${shared(oneHot('vacation'), oneHot(w))}`);
console.log('“vacation” is exactly as unlike “leave” as it is unlike “parking”. No order to get wrong now, but no meaning either.');
console.log('And a real word list is long: Qwen3-0.6B knows 151,936 words and word pieces, so each list would be 151,935 zeros and one 1.');
console.log('\nWhat we want: a short list of numbers per word, where words that mean the same have numbers that are close.');
