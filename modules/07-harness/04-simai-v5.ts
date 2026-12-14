// ④ SimAI v5
// Chapter 6's agent inside the harness, asked as Leo: once with the search working, once with Postgres down.
//
// Needs: chapter 6's index (Playground → 6 · Agentic RAG → Index), the Embedder, Postgres and ChatGPT.
import { needChat } from '../../lib/ai.ts';
import { count, person } from '../../lib/agentic.ts';
import { simai } from '../../lib/harness.ts';

const question = process.argv.slice(2).join(' ') || 'How many vacation days do I get?';
await needChat();
if (!(await count())) { console.log('Chapter 6\'s files are not indexed yet: Playground → 6 · Agentic RAG → Index.'); process.exit(1); }
const leo = person('leo')!;

for (const down of [false, true]) {
  console.log(`── Leo asks “${question}” · search ${down ? 'down (Postgres refuses to connect)' : 'working'}`);
  const r = await simai(question, leo, {
    down, harness: true,
    onEvent: e => {
      if (e.type === 'call') console.log(`  the LLM asks for  search_files(“${(e.input as { query: string }).query}”)`);
      if (e.type === 'result') console.log(`    ${e.error ? `✗ ${e.error}` : `${(e.show as unknown[]).length} pages came back`}`);
    },
  });
  console.log(`  The LLM wrote:  ${r.text.replace(/\s*\n+\s*/g, ' ')}`);
  console.log(r.problems.length ? `  The check:      ✗ ${r.problems.join('; ')}` : '  The check:      ✓ every [n] is a page a search returned');
  console.log(`  Sent:           ${r.sent.replace(/\s*\n+\s*/g, ' ')}\n`);
}
process.exit(0);
