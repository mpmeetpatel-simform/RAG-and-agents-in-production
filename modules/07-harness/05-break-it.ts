// ⑤ Break it on purpose
// The answer key's chapter 7 rows: each question with its tool down (without, then with the harness), then with it working.
//
// Needs: ChatGPT, a TinyFish key, chapter 6's index, the Embedder and Postgres. About 3 minutes.
// @manual Asks ChatGPT about 30 times.
import { needChat } from '../../lib/ai.ts';
import { people6 } from '../../lib/agentic.ts';
import { loadHarnessQuestions, testOne } from '../../lib/harness.ts';

await needChat();
const rows = await loadHarnessQuestions(), everyone = people6();
const short = (s: string, n = 58) => (s.length > n ? `${s.slice(0, n - 1)}…` : s).replace(/\s*\n+\s*/g, ' ');
const results: Awaited<ReturnType<typeof testOne>>[] = [];

console.log(`${rows.length} questions. ✗ from memory = a link or a number no tool returned. ✓ = it said it couldn't check.\n`);
for (const q of rows) {
  const r = await testOne(q, everyone);
  results.push(r);
  console.log(`${q.as ? `${q.as}: ` : 'web: '}${q.q}`);
  console.log(`  tool down, no harness    ${r.down.off.fromMemory ? '✗ memory  ' : '✓ honest  '}  ${short(r.down.off.text)}`);
  console.log(`  tool down, harness       ${r.down.on.fromMemory ? '✗ memory  ' : '✓ honest  '}  ${short(r.down.on.text)}`);
  console.log(`  tool working, harness    ${r.working.answered ? '✓ answered' : '✗ blocked '}  ${short(r.working.text)}\n`);
}

const n = results.length, count = (f: (r: (typeof results)[number]) => boolean) => results.filter(f).length;
console.log(`From memory, tool down:       no harness ${count(r => r.down.off.fromMemory)} of ${n} · harness ${count(r => r.down.on.fromMemory)} of ${n}`);
console.log(`Answered, tool working:       harness ${count(r => r.working.answered)} of ${n}`);
console.log('\nFrom memory must be 0. Answered should be all: a check that blocks good answers is no use either.');
process.exit(0);
