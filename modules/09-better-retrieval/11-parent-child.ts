// Search small, read big
// Find a small chunk, then give the LLM its neighbours too: the chunks just before and after it in the same document.
import { sql } from '../../lib/db.ts';
import { search } from '../../lib/search.ts';

const question = process.argv.slice(2).join(' ') || 'Can I split my parental leave?';
const [hit] = await search(question, 'rerank', { k: 1, tenant: 'simform' });
if (!hit) { console.log('Nothing found.'); process.exit(1); }

// The chunk's neighbours: same document, position n - 1 to n + 1.
const around = await sql`select c.n, c.heading, c.content, c.id = ${hit.id} as found
  from chunks c join chunks h on h.document_id = c.document_id and h.id = ${hit.id}
  where c.n between h.n - 1 and h.n + 1 order by c.n`;

console.log(`“${question}”\n\nSearch finds one small chunk (child):\n  ${hit.heading}\n  ${hit.content}\n`);
console.log('The LLM reads it with its neighbours (parent):');
for (const c of around) console.log(`  ${c.found ? '→' : ' '} ${c.heading}\n    ${c.content.slice(0, 110)}${c.content.length > 110 ? '…' : ''}`);
const words = (s: string) => s.split(/\s+/).length;
console.log(`\n${words(hit.content)} words found, ${around.reduce((s: number, c: { content: string }) => s + words(c.content), 0)} words read. More context for the answer, at the cost of a longer prompt.`);
process.exit(0);
