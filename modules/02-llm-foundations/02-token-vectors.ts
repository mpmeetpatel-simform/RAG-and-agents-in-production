// Tokens → vectors: the embedding table
// Each token ID picks one row of a big table of numbers. Look a few up, and see that similar tokens have similar rows.
// Needs nothing: runs on Node alone. The table is the hand-scored toy from chapter 1; the real sizes are printed at the end.
import { cosine, DIMS, TABLE } from '../../lib/tiny.ts';

// 1. The table: one row per token. Here 10 rows of 4 numbers.
console.log(`token        ${DIMS.map(d => d.padEnd(15)).join('')}`);
TABLE.forEach(([token, row], id) => console.log(`${String(id).padStart(2)} ${token.padEnd(10)}${row.map(x => x.toFixed(2).padEnd(15)).join('')}`));
console.log('(Toy columns with names, so you can read them. A real model\'s columns have no names: training sets every number.)');

// 2. Turning a token into a vector is a lookup by row number. No searching.
const id = TABLE.findIndex(([t]) => t === ' vacation');
console.log(`\nToken ID ${id} → row ${id} → [${TABLE[id]![1].join(', ')}]`);

// 3. Training put tokens that are used the same way close together. Cosine similarity measures "close" (1 = same direction).
console.log('\nHow close is “ vacation” to each token? (cosine)');
const rows = TABLE.map(([t, row]) => ({ t, c: cosine(TABLE[id]![1], row) })).sort((a, b) => b.c - a.c);
for (const { t, c } of rows) console.log(`  ${t.padEnd(10)} ${'█'.repeat(Math.round(c * 30)).padEnd(31)}${c.toFixed(2)}`);

// 4. The real thing (numbers from Qwen3-0.6B's published config).
const rowsReal = 151_936, colsReal = 1_024;
console.log(`\nQwen3-0.6B's table: ${rowsReal.toLocaleString('en')} rows × ${colsReal.toLocaleString('en')} numbers = ${(rowsReal * colsReal).toLocaleString('en')} numbers,`);
console.log('Its model card lists 0.6 billion numbers in all, 0.44 billion of them outside this table. Each token\'s vector is just its row.');
