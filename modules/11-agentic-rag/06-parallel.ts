// Search in parallel, then in steps
// Independent sub-questions can be searched at the same time. Dependent ones can't: the second needs the first's answer.
import { search } from '../../lib/search.ts';
import { sql } from '../../lib/db.ts';
import { loadSheets } from '../../lib/sheets.ts';

const top = (hs: Awaited<ReturnType<typeof search>>) => `${hs[0]?.path.split('/').pop()} › ${hs[0]?.heading.split(' › ').pop()}`;

// 1. Parallel: “What's the hotel limit in London, how many vacation days do I get, and how do I fix E-4471?”
//    Three questions in one. None needs another's answer, so search all three at once.
const parts = ['What is the hotel limit in London?', 'How many vacation days do I get?', 'How do I fix error E-4471?'];
let t = performance.now();
for (const p of parts) await search(p, 'hybrid', { k: 5, tenant: 'simform' });
const oneByOne = performance.now() - t;
t = performance.now();
const all = await Promise.all(parts.map(p => search(p, 'hybrid', { k: 5, tenant: 'simform' })));
const together = performance.now() - t;
console.log('Parallel: three independent parts');
parts.forEach((p, i) => console.log(`  ${p.padEnd(38)} → ${top(all[i]!)}`));
console.log(`  one by one ${Math.round(oneByOne)} ms, all at once ${Math.round(together)} ms\n`);

// 2. Iterative: “The department with the most sick days in Q1: who leads it, and when does it meet?”
//    Step 2 can't start until step 1 knows which department. That's what an agent loop is for.
await loadSheets();
console.log('Iterative: each step needs the one before');
const [worst] = await sql`select department, total from sheets_simform.sick_days_2026_q1 order by total::numeric desc limit 1`;
console.log(`  1. SQL on the sick-days sheet (exact numbers, not search): ${worst.department}, ${worst.total} days`);
const lead = await search(`Who leads the ${worst.department} team?`, 'hybrid', { k: 3, tenant: 'simform' });
console.log(`  2. search “Who leads the ${worst.department} team?” → ${top(lead)}`);
const meet = await search(`When is the ${worst.department} team's weekly meeting?`, 'hybrid', { k: 3, tenant: 'simform' });
console.log(`  3. search “When is the ${worst.department} team's weekly meeting?” → ${top(meet)}`);
console.log(`
Parallel where parts are independent: faster, same answers.
In steps where a part depends on another: slower, but the only way. The agent decides which is which.`);
process.exit(0);
