// Person C wants exactly this: distance
// Person C needs exactly gaming 10, battery 8, lightweight 2. Measure the gap on each feature, square it, add up, take the square root: 0 means exactly what was asked for.
// Needs nothing: runs on Node alone. The scores are a hand-made toy.
import { PEOPLE, pick, rank, SHELF_C, YOU } from '../../lib/vectors.ts';

const c = PEOPLE[2]!;
console.log(`Person C: “${c.wants}”  → target [${YOU.join(', ')}]\n`);

// Distance: √(gap₁² + gap₂² + gap₃²). Smaller = closer.
console.log('Closest first:');
for (const [i, l] of rank(YOU, SHELF_C, 'distance').entries()) {
  const gaps = l.v.map((x, k) => Math.abs(x - YOU[k]!));
  console.log(`  ${i + 1}. ${l.name.padEnd(11)} [${l.v.join(', ')}]`.padEnd(32) + `√(${gaps.map(g => `${g}²`).join(' + ')}) = ${l.score.toFixed(2)}`);
}
const d = pick(YOU, SHELF_C, 'dot').best;
console.log(`\nDot product instead: ${d.name} (${d.score})  ✗ more than Person C asked for`);
console.log(`\nReal-world meaning: "${c.question}"`);
