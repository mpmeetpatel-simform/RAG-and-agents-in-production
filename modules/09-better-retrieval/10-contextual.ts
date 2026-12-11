// Let an LLM write the context
// For one document, ask the chat model to place each chunk in the whole document. Needs ChatGPT (sign in on the app's Setup page).
// @manual One ChatGPT call per chunk: takes a minute or two.
import { chat } from '../../lib/ai.ts';
import { sql } from '../../lib/db.ts';

const path = process.argv[2] ?? 'simform/leave-policy.docx';
const chunks = await sql`select c.heading, c.content from chunks c join documents d on d.id = c.document_id
  where d.path = ${path} and d.status = 'current' order by c.n`;
if (!chunks.length) { console.log(`No chunks for ${path}.`); process.exit(1); }
const whole = chunks.map((c: { heading: string; content: string }) => `## ${c.heading}\n${c.content}`).join('\n\n');

console.log(`${path}: ${chunks.length} chunks. One LLM call each.\n`);
for (const c of chunks) {
  const prompt = `<document>\n${whole}\n</document>\n\nHere is a chunk from that document:\n<chunk>\n${c.content}\n</chunk>\n\nWrite one or two short sentences that place this chunk in the whole document, so it can be found by search. Reply with only those sentences.`;
  try {
    const t = performance.now();
    const context = await chat(prompt);
    console.log(`${c.heading}  (${((performance.now() - t) / 1000).toFixed(1)} s)\n  context: ${context.trim()}\n  text:    ${c.content.slice(0, 90)}…\n`);
  } catch (e) {
    console.log(`The chat model is not available: ${(e as Error).message}`);
    process.exit(1);
  }
}
console.log('In production you would save this as the chunk’s context (instead of the header) and embed it with the text.');
console.log('Here headers already work well, so we keep them: an LLM call per chunk is thousands of calls for the archive.');
process.exit(0);
