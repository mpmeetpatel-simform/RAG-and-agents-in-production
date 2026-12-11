// What a vector is
// A vector is an ordered list of numbers. Draw one as an arrow, measure its length and direction, and see how a computer stores it.
// Needs nothing: runs on Node alone.
import { BYTES_PER_NUMBER, COLOURS, direction, length, SIZES, stored, toLength1 } from '../../lib/vectors.ts';

// 1. A list of 2 numbers is an arrow: 3 steps right, 2 steps up.
const v = [3, 2];
console.log(`v = [${v.join(', ')}]   (a vector with 2 numbers: its dimension is 2)`);
console.log(`  length:    √(3² + 2²) = ${length(v).toFixed(2)}`);
console.log(`  direction: ${direction(v).toFixed(0)}° from “right”`);
console.log(`  [2, 3] is a different vector: same numbers, other order → direction ${direction([2, 3]).toFixed(0)}°. Order matters.`);

// 2. Same direction, length 1. Only the direction is kept: this is how embedding models hand vectors out.
const unit = toLength1(v);
console.log(`\nScaled to length 1: [${unit.map(x => x.toFixed(3)).join(', ')}]  → length ${length(unit).toFixed(2)}, direction still ${direction(unit).toFixed(0)}°`);

// 3. More numbers, same idea. A colour is a vector of 3: [red, green, blue].
console.log('\nA colour is a vector of 3 numbers, [red, green, blue]:');
for (const [name, rgb] of COLOURS) console.log(`  ${name.padEnd(7)} [${rgb.join(', ')}]`);
const diff = (a: number[], b: number[]) => a.map((x, i) => Math.abs(x - b[i]!)).join(', ');
console.log(`  orange vs amber: differences [${diff(COLOURS[0]![1], COLOURS[1]![1])}]: close numbers, similar colours.`);
console.log(`  orange vs navy:  differences [${diff(COLOURS[0]![1], COLOURS[2]![1])}]: far apart, nothing alike.`);
console.log('  With 3 numbers you can still picture it (a point in a room). With 1,024 you can’t, but the maths is the same.');

// 4. In memory: each number takes 4 bytes, and is stored very nearly, not exactly.
console.log(`\nIn memory, each number takes ${BYTES_PER_NUMBER} bytes (a 32-bit float):`);
console.log(`  0.1 is stored as ${stored(0.1)}. Close enough for meaning.`);
for (const s of SIZES) console.log(`  ${s.who.padEnd(30)} ${s.numbers.toLocaleString('en').padStart(5)} numbers × ${BYTES_PER_NUMBER} = ${(s.numbers * BYTES_PER_NUMBER).toLocaleString('en').padStart(6)} bytes   (${s.source})`);
