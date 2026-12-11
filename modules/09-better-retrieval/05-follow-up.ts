// Rewrite follow-up questions
// “and for part-timers?” only makes sense after the question before it. Search with it as typed, then rewritten.
import { needChat } from '../../lib/ai.ts';
import { rewrite, type Turn } from '../../lib/questions.ts';
import { search } from '../../lib/search.ts';

await needChat();
const history: Turn[] = [
  { role: 'user', content: 'How many vacation days do I get per year?' },
  { role: 'assistant', content: 'Full-time staff get 25 days of annual leave a year, plus public holidays [1].' },
];
const typed = 'and for part-timers?';
const show = async (q: string) => (await search(q, 'rerank', { k: 3, tenant: 'simform' }))
  .map((h, i) => `  ${i + 1}. ${h.content.includes('Part-time staff get leave') ? '✓' : ' '} ${h.heading}`).join('\n');

console.log(`Earlier: “${history[0]!.content}”\nNow:     “${typed}”\n\nSearch with what was typed:\n${await show(typed)}`);
const t = performance.now();
const full = await rewrite(typed, history);
console.log(`\nRewritten by the LLM (${((performance.now() - t) / 1000).toFixed(1)} s): “${full}”\n${await show(full)}`);
console.log('\n✓ = the chunk that says how much leave part-timers get. The app rewrites follow-ups like this from now on.');
process.exit(0);
