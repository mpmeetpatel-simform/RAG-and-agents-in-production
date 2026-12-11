// Search with a made-up answer (HyDE)
// The LLM writes a fake policy sentence that answers the question. Its vector lands closer to the real policy than the question's.
import { embedQuery, needChat } from '../../lib/ai.ts';
import { sql, toVector } from '../../lib/db.ts';
import { hyde } from '../../lib/questions.ts';

await needChat();
const question = process.argv.slice(2).join(' ') || 'Can I fly business class to New York?';
const fake = await hyde(question);
console.log(`“${question}”\n\nThe LLM's made-up answer (details may be wrong, it doesn't matter):\n  ${fake}\n`);

const top = async (text: string) => sql`select c.heading, c.content, 1 - (c.embedding <=> ${toVector(await embedQuery(text))}::vector) as score
  from chunks c where c.tenant = 'simform' order by c.embedding <=> ${toVector(await embedQuery(text))}::vector limit 3`;
for (const [label, text] of [['the question', question], ['the made-up answer', fake]] as const) {
  console.log(`Searching with ${label}:`);
  for (const h of await top(text)) console.log(`  ${h.score.toFixed(3)}  ${h.heading}\n         ${h.content.slice(0, 90)}…`);
  console.log();
}
console.log('The made-up answer sounds like a policy, so it sits closer to real policy text. The LLM still answers only from the real chunks.');
process.exit(0);
