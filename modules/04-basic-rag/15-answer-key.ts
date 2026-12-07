// Run the answer key
// Every test question in data/questions.jsonl, through the search you just built. The number every later chapter tries to keep or beat.
// @manual Searches every test question once (about a minute).
import { addToScoreboard, evaluate, printReport } from '../../lib/eval.ts';
import { search } from '../../lib/search.ts';

const run = await evaluate(q => search(q.q, 'dense', { k: 10, tenant: q.tenant }));
printReport('Postgres + pgvector, by meaning', run, { recallOnly: true });
await addToScoreboard('4', 'Postgres + pgvector (dense)', run.metrics);
console.log('\n● = in the top 5   ○ = found, but lower   · = not found at all');
console.log('Saved to SCOREBOARD.md. The Results tab shows it; every later chapter adds a row next to it.');
process.exit(0);
