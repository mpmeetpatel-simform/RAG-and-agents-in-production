// Person A strongly likes something: dot product
// Person A loves gaming: the more power, the better. Multiply feature by feature and add up: a bigger number is a stronger match. Cosine can't see the difference.
// Needs nothing: runs on Node alone. The scores are a hand-made toy.
import { cosine, dot, LAPTOP_AXES, PEOPLE, rank, SHELF_A, YOU } from '../../lib/vectors.ts';

const a = PEOPLE[0]!;
console.log(`Person A: “${a.wants}”`);
LAPTOP_AXES.forEach((x, i) => console.log(`  ${x.padEnd(20)} ${YOU[i]}`));
console.log(`Person A's vector: [${YOU.join(', ')}]\n`);

// 1. Dot product: multiply feature by feature, add up.
for (const l of SHELF_A) console.log(`A × ${l.name.padEnd(11)} = ${YOU.map((y, i) => `${y}×${l.v[i]}`).join(' + ')} = ${dot(YOU, l.v)}`);

// 2. Ranked: bigger = stronger match.
console.log('\nStrongest match first:');
for (const [i, l] of rank(YOU, SHELF_A, 'dot').entries()) console.log(`  ${i + 1}. ${l.name.padEnd(11)} ${'█'.repeat(Math.round(l.score / 8))} ${l.score}`);

// 3. Cosine only sees the pattern: it ties the strong and the weak laptop.
console.log(`\nCosine instead: Gamer Pro ${cosine(YOU, SHELF_A[0]!.v).toFixed(3)}, Gamer Lite ${cosine(YOU, SHELF_A[1]!.v).toFixed(3)}  ✗ a tie`);
console.log(`\nReal-world meaning: "${a.question}"`);
