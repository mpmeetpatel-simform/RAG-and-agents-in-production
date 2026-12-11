// Chunks without their page title
// Ask which day the legal team meets. Eight chunks say “The weekly team meeting is on …”, and none says which team.
import { hasColumn } from '../../lib/db.ts';
import { denseSearch } from '../../lib/search.ts';

if (await hasColumn('chunks', 'context')) console.log('(Step 02 already added headers. Results below are with headers.)\n');
const question = 'When is the legal team\'s weekly meeting?';
console.log(`“${question}”   (answer: Friday 10:00)\n`);
for (const [i, h] of (await denseSearch(question, { k: 6, tenant: 'simform' })).entries())
  console.log(`  ${i + 1}. ${h.content.includes('Friday 10:00') ? '✓' : ' '} ${h.score.toFixed(3)}  “${h.content.slice(0, 50)}”   ← from ${h.heading}`);
console.log('\nThe team name is only in the heading. The vector was made from the text alone, so all teams look the same.');
process.exit(0);
