// Look at the chunks
// Print every chunk of one document with the default strategy, the way search will see them.
import { chunk, tokens } from '../../lib/chunk.ts';
import { parseFile } from '../../lib/parse.ts';

const path = process.argv[2] ?? 'data/docs/acme/leave-policy.docx';
const chunks = chunk(await parseFile(path, { ocr: true }));
console.log(`${path}: ${chunks.length} chunks\n`);
for (const [i, c] of chunks.entries()) {
  console.log(`#${i + 1}  ${c.heading}${c.page ? `  (page ${c.page})` : ''}  · ${tokens(c.text)} tokens`);
  console.log(`    ${c.text.replace(/\n/g, '\n    ')}\n`);
}
console.log('Try another file: node modules/04-basic-rag/07-see-chunks.ts data/docs/acme/benefits-overview.xlsx');
