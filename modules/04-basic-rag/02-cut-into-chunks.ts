// ② Cut into chunks
// One chunk per section, so “Annual leave” is a chunk of its own. This is what search will compare.
import { chunk, tokens } from '../../lib/chunk.ts';
import { parseFile } from '../../lib/parse.ts';

const path = process.argv[2] ?? 'data/docs/simform/employee-handbook-2026.pdf';
const chunks = chunk(await parseFile(path));
console.log(`${path}: ${chunks.length} chunks\n`);
for (const [i, c] of chunks.entries()) {
  console.log(`#${i + 1}  ${c.heading}${c.page ? `  (page ${c.page})` : ''}  · ${tokens(c.text)} tokens`);
  console.log(`    ${c.text.replace(/\n/g, '\n    ')}\n`);
}
