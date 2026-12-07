// Three ways to cut
// Chunk the same document three ways and see where each one cuts.
import { STRATEGIES, tokens } from '../../lib/chunk.ts';
import { parseFile } from '../../lib/parse.ts';

const doc = await parseFile(process.argv[2] ?? 'data/docs/acme/employee-handbook-2026.pdf');
console.log(`${doc.title}: ${doc.blocks.length} blocks, ${tokens(doc.blocks.map(b => b.text).join(' '))} tokens in total\n`);

for (const [name, cut] of Object.entries(STRATEGIES)) {
  const chunks = cut(doc);
  console.log(`— ${name}: ${chunks.length} chunks —`);
  for (const c of chunks.slice(0, 3)) console.log(`  ${String(tokens(c.text)).padStart(4)} tok │ ${c.heading.split(' › ').at(-1)!.slice(0, 22).padEnd(22)} │ ${c.text.slice(0, 40)} … ${c.text.slice(-30)}`);
  console.log();
}
console.log('Look at where each chunk starts and ends. Fixed size cuts mid-sentence; headings keep a section together.');
