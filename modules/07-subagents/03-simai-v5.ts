// ③ SimAI v5: a main agent and its helpers
// Chapter 6's agent with one more tool, ask_helper. Arjun asks again: one helper per department, all at the same time.
//
// Needs: step 1 first (it fills schema ch07), the Embedder, Postgres and ChatGPT.
// @manual Asks ChatGPT 20 to 40 times: the main agent's steps and every helper's.
import type { AgentEvent } from '../../lib/agent.ts';
import { needChat } from '../../lib/ai.ts';
import { covers, measure, NEEDED, named, OFF, person, team } from '../../lib/subagents.ts';

const question = process.argv.slice(2).join(' ') || 'Who is off next week? Go through every department: its head and its leads.';
await needChat();

const arjun = person('arjun')!, events: AgentEvent[] = [], got = new Set<string>(), helpers = new Map<string, number>();
console.log(`Arjun asks: “${question}”\n`);
const run = await team(question, arjun, {
  onEvent: e => {
    events.push(e);
    if (e.type === 'call') {
      if (e.tool === 'ask_helper') { helpers.set(e.id, helpers.size + 1); console.log(`  step ${e.step}  helper ${helpers.size} gets:  “${e.input.task}”`); }
      else console.log(`  step ${e.step}  search_files(“${e.input.query}”)`);
    }
    if (e.type === 'sub' && e.event.type === 'result') for (const p of (e.event.show ?? []) as { path: string; heading: string }[]) covers(p).forEach(c => got.add(c));
    if (e.type === 'result' && e.tool === 'ask_helper') {
      const r = e.show as { report: string; calls: number; ms: number };
      console.log(`\n  helper ${helpers.get(e.id)} is back after ${r.calls} searches, ${(r.ms / 1000).toFixed(0)} s:\n    ${r.report.replace(/\n+/g, '\n    ')}\n`);
    }
  },
});

const m = measure(events), off = OFF.flatMap(d => d.people).length;
console.log(`SimAI v5:\n${run.text}\n`);
console.log(`${m.helpers} helpers, ${m.calls} LLM calls in all, ${m.tokens.toLocaleString('en')} tokens in all, ${(run.ms / 1000).toFixed(0)} s.`);
console.log(`The main agent read ${m.mainLast.toLocaleString('en')} tokens to write the answer: the question and the helpers' reports.`);
console.log(`Pages a full answer needs: ${got.size} of ${NEEDED.length} reached a helper. People who are off: the answer names ${named(run.text).length} of ${off}.`);
process.exit(0);
