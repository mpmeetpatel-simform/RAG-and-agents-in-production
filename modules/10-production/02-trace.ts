// Trace every step
// Run a question through search and answer, record each step with its time and details, save it, and read it back.
import { answer } from '../../lib/answer.ts';
import { chatAccounts } from '../../lib/ai.ts';
import { sql } from '../../lib/db.ts';
import { search } from '../../lib/search.ts';
import { Trace } from '../../lib/trace.ts';

const question = process.argv.slice(2).join(' ') || 'How many weeks of parental leave does the primary caregiver get?';
const trace = new Trace(question, 'simform');

const hits = await trace.step('search', () => search(question, 'rerank', { k: 5, tenant: 'simform' }),
  hits => ({ mode: 'rerank', chunks: hits.map(h => `${h.path} › ${h.heading} (${h.score.toFixed(2)})`) }));

const chatReady = await chatAccounts().then(() => true, () => false);
if (chatReady) await trace.step('answer', () => answer(question, hits), text => ({ answer: text.slice(0, 200) })).catch(() => {});
else trace.spans.push({ name: 'answer', ms: 0, error: 'skipped: no ChatGPT account signed in' });

const id = await trace.save();
const [saved] = await sql`select * from traces where id = ${id}`;
console.log(`Saved trace #${id}: “${saved.question}” (${saved.who}), ${saved.total_ms} ms in total\n`);
for (const s of saved.spans) {
  console.log(`  ${s.name.padEnd(8)} ${String(Math.round(s.ms)).padStart(6)} ms  ${s.error ? `✗ ${s.error}` : ''}`);
  if (s.detail) for (const [k, v] of Object.entries(s.detail)) console.log(`           ${k}: ${Array.isArray(v) ? `\n             ${v.join('\n             ')}` : v}`);
}
const [{ n }] = await sql`select count(*)::int as n from traces`;
console.log(`\n${n} traces saved so far. The app saves one for every question asked in the playground.`);
process.exit(0);
