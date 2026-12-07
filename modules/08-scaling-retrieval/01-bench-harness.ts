// One number isn't a benchmark
// Time the same search once, then 30 times after a warm-up. See how much single timings jump around.
import { embedQuery } from '../../lib/ai.ts';
import { bench, fmt } from '../../lib/bench.ts';
import { sql, toVector } from '../../lib/db.ts';

const v = toVector(await embedQuery('How many vacation days do I get?'));
const once = async () => { const t = performance.now(); await sql`select id from chunks order by embedding <=> ${v}::vector limit 5`; return performance.now() - t; };

console.log('Five single timings of the same query:');
for (let i = 0; i < 5; i++) console.log(`  run ${i + 1}: ${fmt(await once())}`);

const s = await bench(() => sql`select id from chunks order by embedding <=> ${v}::vector limit 5`, { runs: 30, warmup: 3 });
console.log(`\n30 runs after 3 warm-up runs:\n  p50 ${fmt(s.p50)}   p95 ${fmt(s.p95)}   min ${fmt(s.min)}   max ${fmt(s.max)}   mean ${fmt(s.mean)}`);
console.log('\nThe first run pays for cold caches. From now on: warm up, repeat, report p50 and p95.');
process.exit(0);
