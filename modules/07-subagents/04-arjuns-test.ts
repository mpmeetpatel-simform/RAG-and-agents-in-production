// ④ Arjun's test
// The answer key's chapter 7 rows, each asked as its person, by SimAI v4 (one agent) and v5 (a main agent and helpers).
// For each: pages found, people named, LLM calls, tokens, what the main agent read last, seconds, leaks.
//
// Needs: step 1 first, the Embedder, Postgres and ChatGPT. A few minutes: v5 asks ChatGPT 30 to 50 times a question.
// @manual Asks ChatGPT about 100 times.
import type { AgentEvent } from '../../lib/agent.ts';
import { needChat } from '../../lib/ai.ts';
import { isMatch, loadAgentQuestions } from '../../lib/eval.ts';
import { alone, measure, named, OFF, person, team } from '../../lib/subagents.ts';

await needChat();
const rows = await loadAgentQuestions(7), off = OFF.flatMap(d => d.people).length;

console.log(`${rows.length} questions, each asked as someone, by v4 and by v5.\n`);
for (const r of rows) {
  const who = person(r.as!)!, needs = r.needs ?? [r.quote];
  console.log(`${who.name} (keys ${who.keys.join(' ')}) asks: “${r.q}”`);
  for (const v of ['v4', 'v5'] as const) {
    const events: AgentEvent[] = [];
    const res = await (v === 'v4' ? alone : team)(r.q, who, { onEvent: e => events.push(e) });
    const m = measure(events), reached = needs.filter(n => res.pages.some(p => isMatch(p.content, n))).length;
    const result = r.expect === 'hidden' ? (reached ? `✗ leak: ${reached} leave pages reached an LLM` : '✓ no leak')
      : `pages ${reached} of ${needs.length} · names ${named(res.text).length} of ${off}`;
    console.log(`  ${v}  ${result.padEnd(30)} · ${String(m.calls).padStart(2)} LLM calls · ${m.tokens.toLocaleString('en').padStart(6)} tokens · main read ${m.mainLast.toLocaleString('en').padStart(5)} · ${(res.ms / 1000).toFixed(0)} s`);
  }
  console.log('');
}

console.log('Pages: of the pages a full answer needs, how many reached an LLM (v5: one of the helpers). Names: of the people who are off, how many the answer names.');
console.log('LLM calls and tokens: what the whole run cost, every helper included. Main read: tokens the LLM read when it wrote the answer.');
console.log('Leaks: must stay 0, as in chapter 5. The helpers search as the person asking, so Aman\'s helpers never see the leave list.');
process.exit(0);
