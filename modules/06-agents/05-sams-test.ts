// ⑤ Sam's test
// The answer key's chapter 6 rows, each asked as its person, by SimAI v3 (one search) and v4 (the agent).
// For each: pages found (of those the answer needs), searches, seconds, leaks.
//
// Needs: step 3 first, the Embedder, Postgres and ChatGPT. About a minute: every agent run asks ChatGPT several times.
// @manual Asks ChatGPT about 15 times.
import { needChat } from '../../lib/ai.ts';
import { agent, oneSearch, person } from '../../lib/agentic.ts';
import { isMatch, loadAgentQuestions } from '../../lib/eval.ts';

await needChat();
const rows = await loadAgentQuestions();
type Row = { found: number; needed: number; searches: number; ms: number; leak: boolean };
const total: Record<'v3' | 'v4', Row[]> = { v3: [], v4: [] };

console.log(`${rows.length} questions, each asked as someone. ✓ = a page the answer needs reached the LLM.\n`);
console.log(`  ${'who'.padEnd(6)}${'question'.padEnd(66)}${'v3 · one search'.padEnd(36)}v4 · the agent`);
for (const r of rows) {
  const who = person(r.as!)!, needs = r.needs ?? [r.quote], cells: string[] = [];
  for (const v of ['v3', 'v4'] as const) {
    const t = performance.now();
    const res = v === 'v3' ? await oneSearch(r.q, who).then(x => ({ pages: x.hits, calls: 1 })) : await agent(r.q, who).then(x => ({ pages: x.pages, calls: x.calls }));
    const reached = needs.filter(n => res.pages.some(p => isMatch(p.content, n))).length;
    const row = { found: r.expect === 'hidden' ? 0 : reached, needed: r.expect === 'hidden' ? 0 : needs.length, searches: res.calls, ms: performance.now() - t, leak: r.expect === 'hidden' && reached > 0 };
    total[v].push(row);
    cells.push(`${r.expect === 'hidden' ? (row.leak ? '✗ leak' : '✓ no leak') : `${reached} of ${needs.length} pages`} · ${res.calls} search${res.calls === 1 ? '' : 'es'} · ${(row.ms / 1000).toFixed(0)} s`);
  }
  console.log(`  ${r.as!.padEnd(6)}${r.q.slice(0, 64).padEnd(66)}${cells[0]!.padEnd(36)}${cells[1]}`);
}

console.log('');
for (const v of ['v3', 'v4'] as const) {
  const t = total[v], found = t.reduce((s, x) => s + x.found, 0), needed = t.reduce((s, x) => s + x.needed, 0);
  console.log(`  ${v}  pages found ${(found / needed).toFixed(2)} · searches ${(t.reduce((s, x) => s + x.searches, 0) / t.length).toFixed(1)} a question · ${(t.reduce((s, x) => s + x.ms, 0) / t.length / 1000).toFixed(1)} s a question · leaks ${t.filter(x => x.leak).length}`);
}
console.log('\nPages found: of the pages the answers need, the share that reached the LLM. 1.00 = all of them.');
console.log('Searches and seconds: what the agent costs. Leaks: must stay 0, as in chapter 5.');
process.exit(0);
