// ③ Today's date, without breaking the cache
// The same long prompt, sent 6 times each way: the day at the end, then the time to the second at the top. How much does the provider reuse?
//
// Needs: ChatGPT. About 20 seconds: 12 short calls on one account.
import { needChat } from '../../lib/ai.ts';
import { cacheTest, longStart, promptWith } from '../../lib/harness.ts';

await needChat();
const start = await longStart();
console.log('The day at the end:   …' + promptWith(start, 'end').slice(-60).replace(/\n/g, ' ⏎ '));
console.log('The time at the top:  ' + promptWith(start, 'top').slice(0, 60).replace(/\n/g, ' ⏎ ') + '…\n');

console.log(`  ${'way'.padEnd(22)}${'call'.padEnd(6)}${'tokens in'.padEnd(12)}${'reused'.padEnd(16)}seconds`);
const rows = await cacheTest(6, r => console.log(`  ${(r.way === 'end' ? 'the day at the end' : 'the time at the top').padEnd(22)}${String(r.call).padEnd(6)}${r.input.toLocaleString('en').padEnd(12)}${`${r.reused.toLocaleString('en')} (${Math.round((r.reused / r.input) * 100)}%)`.padEnd(16)}${(r.ms / 1000).toFixed(1)}`));

for (const way of ['end', 'top'] as const) {
  const rs = rows.filter(r => r.way === way), reused = rs.reduce((s, r) => s + r.reused, 0), input = rs.reduce((s, r) => s + r.input, 0);
  console.log(`\n${way === 'end' ? 'The day at the end ' : 'The time at the top'}: ${Math.round((reused / input) * 100)}% of all tokens sent were reused.`);
}
console.log('\nThe provider reuses a prompt only from its first token to the first one that changed.');
process.exit(0);
