// Person B looks for something similar: cosine
// Person B likes the Gamer Pro and wants laptops like it. Cosine compares the pattern only, so Gamer Lite, half the size, scores 1. Dot product would pick the biggest numbers.
// Needs nothing: runs on Node alone. The scores are a hand-made toy.
import { cosine, dot, GAMER_PRO, mix, PEOPLE, pick, rank, shelfB } from '../../lib/vectors.ts';

const b = PEOPLE[1]!, shelf = shelfB();
console.log(`Person B: “${b.wants}”\n`);

// 1. Each laptop's pattern: the share of each feature.
for (const l of [GAMER_PRO, ...shelf]) console.log(`${l.name.padEnd(11)} [${l.v.join(', ')}]`.padEnd(32) + `gaming ${mix(l.v)[0]}% · battery ${mix(l.v)[1]}% · light ${mix(l.v)[2]}%`);

// 2. Cosine with the Gamer Pro: 1 = the same pattern.
console.log('\nMost alike first:');
for (const [i, l] of rank(GAMER_PRO.v, shelf, 'cosine').entries()) console.log(`  ${i + 1}. ${l.name.padEnd(11)} ${l.score.toFixed(3)}`);

// 3. Grow or shrink Gamer Lite: cosine stays 1, the dot product changes with the size.
console.log('\nGamer Lite at different sizes:');
for (const size of [0.25, 0.5, 1]) {
  const v = shelfB(size)[0]!.v;
  console.log(`  × ${String(size).padEnd(4)} [${v.join(', ')}]`.padEnd(30) + `cosine ${cosine(GAMER_PRO.v, v).toFixed(3)}   dot ${dot(GAMER_PRO.v, v)}`);
}
const d = pick(GAMER_PRO.v, shelf, 'dot').best;
console.log(`\nDot product instead: ${d.name} (${d.score})  ✗ bigger, not more alike`);
console.log(`\nReal-world meaning: "${b.question}"`);
