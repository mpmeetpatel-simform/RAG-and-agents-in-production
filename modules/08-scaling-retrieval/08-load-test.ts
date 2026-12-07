// Load test
// 64 searches, sent 1, 4 and 16 at a time. Watch throughput rise, then p95 climb as everyone waits for the same servers.
import { addToBenchmarks, fmt, stats } from '../../lib/bench.ts';
import { loadQuestions } from '../../lib/eval.ts';
import { search } from '../../lib/search.ts';

const questions = (await loadQuestions()).map(q => q.q);
await search(questions[0]!, 'dense'); // warm up
console.log('at once   searches/sec   p50        p95');
for (const concurrency of [1, 4, 16]) {
  const ms: number[] = [];
  let next = 0;
  const started = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < 64) {
      const q = questions[next++ % questions.length]!, t = performance.now();
      await search(q, 'dense', { k: 5 });
      ms.push(performance.now() - t);
    }
  }));
  const s = stats(ms), perSec = 64 / ((performance.now() - started) / 1000);
  console.log(`${String(concurrency).padStart(7)}   ${perSec.toFixed(1).padStart(12)}   ${fmt(s.p50).padEnd(9)}  ${fmt(s.p95)}`);
  await addToBenchmarks('8', 'search under load', `${concurrency} at once`, s);
}
console.log('\nPast some point, more users at once only means longer waits: that is the capacity of this setup.');
process.exit(0);
