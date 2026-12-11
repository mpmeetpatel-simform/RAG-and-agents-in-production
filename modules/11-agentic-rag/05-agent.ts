// The agent
// Give the LLM the tools and the question, and print every step it takes. Needs ChatGPT (sign in on the app's Setup page).
import { needChat } from '../../lib/ai.ts';
import { runAgent } from '../../lib/agent.ts';
import { loadSheets } from '../../lib/sheets.ts';

await needChat();
await loadSheets();
const question = process.argv.slice(2).join(' ') || 'The department with the most sick days per person in Q1: who leads it, and when is its weekly team meeting?';
console.log(`“${question}”\n`);
const started = performance.now();
let n = 0;
const { text, sources, steps } = await runAgent(question, { tenant: 'simform' }, {
  onEvent: e => console.log(`step ${++n}  ${e.kind === 'sql' ? 'SQL   ' : 'search'}  ${e.input.replace(/\s+/g, ' ')}\n        → ${e.summary} (${Math.round(e.ms)} ms)`),
});
console.log(`\nAnswer:\n${text}\n`);
sources.forEach((s, i) => console.log(`  [${i + 1}] ${s.path} › ${s.heading}`));
console.log(`\n${steps} LLM turns, ${n} tool calls, ${((performance.now() - started) / 1000).toFixed(1)} s. Expected: Support, Leo Costa, Tuesday 09:00.`);
process.exit(0);
