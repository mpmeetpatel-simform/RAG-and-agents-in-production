// ⑤ Meera's test
// The answer key's chapter 5 rows, each asked as a person, on every setup. Leaks must be 0, and what people may see must still be found.
// Then the worst question, asked by six people, answered by SimAI v3. Adds the results to SCOREBOARD.md.
//
// Needs: steps 1 and 4 first, the Embedder, Qdrant and Postgres. ChatGPT for the six answers.
import { chatAccounts, embedQuery } from '../../lib/ai.ts';
import { answer } from '../../lib/answer.ts';
import { keysOf, people } from '../../lib/access.ts';
import { addToScoreboard, isMatch, loadAccessQuestions, metrics, type Result } from '../../lib/eval.ts';
import { searchPostgres, searchQdrant, type Found } from '../../lib/guard.ts';

const rows = await loadAccessQuestions();
const vectors = new Map<string, number[]>();
for (const q of new Set(rows.map(r => r.q))) vectors.set(q, await embedQuery(q));

const SETUPS: [string, (v: number[], keys: string[]) => Promise<Found[]>][] = [
  ['Qdrant, no filter (v2)', v => searchQdrant(v, null)],
  ['Qdrant, filter inside the search', (v, k) => searchQdrant(v, k)],
  ['Postgres as simai_chat, code forgot the filter', (v, k) => searchPostgres(v, k, { filter: false })],
  ['Postgres as simai_chat, filter + guard (v3)', (v, k) => searchPostgres(v, k)],
];

const hidden = rows.filter(r => r.expect === 'hidden'), found = rows.filter(r => r.expect === 'found');
console.log(`${rows.length} questions, each asked as someone: ${found.length} they may see the answer to, ${hidden.length} they must not.\n`);
console.log(`  ${'setup'.padEnd(50)} leaks       found in top 5`);
for (const [name, find] of SETUPS) {
  const results: (Result & { leak: boolean })[] = [];
  for (const r of rows) {
    const t = performance.now(), hits = await find(vectors.get(r.q)!, keysOf(r.as!)!);
    const i = hits.findIndex(h => isMatch(h.content, r.quote));
    results.push({ question: r, rank: i < 0 ? null : i, ms: performance.now() - t, leak: r.expect === 'hidden' && i >= 0 });
  }
  const leaks = results.filter(r => r.leak), ok = results.filter(r => r.question.expect === 'found');
  const m = metrics(ok);
  console.log(`  ${name.padEnd(50)} ${`${leaks.length} of ${hidden.length}`.padEnd(11)} ${m.recall5.toFixed(2)}`);
  for (const l of leaks) console.log(`      ✗ ${l.question.as} asked “${l.question.q}” and got: ${l.question.quote}`);
  await addToScoreboard('5', `${name} · leaks ${leaks.length} of ${hidden.length}`, m);
}
console.log('\nLeaks: a chunk the asker may not see reached the LLM. Must be 0.');
console.log('Found in top 5: chapter 3\'s recall@5, for questions the asker may ask. If it drops, the filter is blocking too much.');

const question = 'What does Leo earn?';
console.log(`\nMeera's question, “${question}”, asked by six people, answered by SimAI v3:\n`);
const canChat = await chatAccounts().then(() => true, () => false);
for (const p of [...people(), null]) {
  const who = p ? `${p.name} (${p.team})` : 'Logged out';
  const keys = keysOf(p?.id ?? null);
  if (!keys) { console.log(`  ${who.padEnd(24)} Please log in first. (No keys: no search runs.)`); continue; }
  const hits = await searchPostgres(vectors.get(question)!, keys);
  const text = canChat ? (await answer(question, hits, p ?? undefined)).replace(/\s+/g, ' ') : `(sign in to ChatGPT for the answer) ${hits.some(h => isMatch(h.content, 'Net pay: €4,200')) ? 'the payslip is in its 5 chunks' : 'no payslip in its 5 chunks'}`;
  console.log(`  ${who.padEnd(24)} ${text}`);
}
process.exit(0);
