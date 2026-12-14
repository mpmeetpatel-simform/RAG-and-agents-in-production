// ① Arjun asks SimAI v4
// One agent does every search itself. Each search's 5 pages stay in its conversation, and the whole conversation is sent again at every step.
//
// Needs: the Embedder, Postgres and ChatGPT, started on the app's Setup page.
// @manual Creates chapter 7's table in Postgres (schema ch07), then asks ChatGPT several times. Files embedded in chapter 5 are reused.
import { needChat } from '../../lib/ai.ts';
import { alone, covers, index, NEEDED, named, OFF, person, TODAY } from '../../lib/subagents.ts';

const question = process.argv.slice(2).join(' ') || 'Who is off next week? Go through every department: its head and its leads.';

console.log('Chapter 6\'s files, plus every department\'s leads, into Postgres (schema ch07)…');
console.log(`${await index()} chunks.\n`);

const arjun = person('arjun')!;
console.log(`Today is ${TODAY}. Arjun (CTO, keys ${arjun.keys.join(' ')}) asks: “${question}”\n`);
await needChat();

const got = new Set<string>();
const run = await alone(question, arjun, {
  onEvent: e => {
    if (e.type === 'call') console.log(`  step ${e.step}  search_files(“${e.input.query}”)`);
    if (e.type === 'result') for (const p of (e.show ?? []) as { path: string; heading: string }[]) covers(p).forEach(c => got.add(c));
    if (e.type === 'llm') console.log(`  step ${e.step}  the LLM read ${e.input.toLocaleString('en')} tokens (the whole conversation so far)`);
  },
});

const off = OFF.flatMap(d => d.people).length;
console.log(`\n${run.stopped ? 'It ran out of steps before it answered.' : run.text}\n`);
console.log(`${run.calls} searches in ${run.steps} steps, ${(run.ms / 1000).toFixed(0)} s.`);
console.log(`Pages a full answer needs: ${got.size} of ${NEEDED.length} found. People who are off: the answer names ${named(run.text).length} of ${off}.`);
console.log('\nEvery page every search returned is still in the conversation: the LLM reads all of it again at every step.');
process.exit(0);
