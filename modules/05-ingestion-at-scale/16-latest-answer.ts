// Only the latest, by default
// Ask about parental leave with both versions searchable, then with only the current one.
import { answer } from '../../lib/answer.ts';
import { hasColumn } from '../../lib/db.ts';
import { search } from '../../lib/search.ts';

if (!(await hasColumn('documents', 'status'))) { console.log('Run step 02 first.'); process.exit(1); }
const question = 'How many weeks of parental leave does the primary caregiver get?';
console.log(`“${question}”`);
for (const latestOnly of [false, true]) {
  const hits = await search(question, 'dense', { k: 5, tenant: 'simform', latestOnly });
  console.log(`\n${latestOnly ? 'Only current versions (the default now):' : 'All versions:'}`);
  for (const h of hits.slice(0, 3)) console.log(`  ${(h.status ?? '').padEnd(10)}  ${h.path} › ${h.heading.split(' › ').at(-1)}: ${h.content.slice(0, 70)}…`);
  try { console.log(`  Answer: ${(await answer(question, hits)).replace(/\n+/g, ' ')}`); }
  catch { console.log('  (Sign in to ChatGPT on the Setup page in the app to see the answers too.)'); }
}
process.exit(0);
