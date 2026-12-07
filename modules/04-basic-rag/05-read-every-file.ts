// Read every file
// Run all of Acme's files through parseFile(), count what came out per type, and check for the usual mistakes:
// empty files, leftover junk (cookie banners, page numbers), tiny fragments.
import { extname, join } from 'node:path';
import { DOCS, listFiles } from '../../lib/ingest.ts';
import { parseFile } from '../../lib/parse.ts';

const ocr = process.argv.includes('--ocr'); // also OCR scanned PDFs (needs Docling)
const JUNK = [/cookie/i, /^Page \d+ of \d+$/, /accept all/i, /©/];
const stats = new Map<string, { files: number; blocks: number; ms: number }>();
const problems: string[] = [];

for (const file of await listFiles(join(DOCS, 'acme'))) {
  const name = file.slice(DOCS.length + 1), started = performance.now();
  const doc = await parseFile(file, { ocr });
  const s = stats.get(extname(file)) ?? { files: 0, blocks: 0, ms: 0 };
  s.files++; s.blocks += doc.blocks.length; s.ms += performance.now() - started;
  stats.set(extname(file), s);
  if (!doc.blocks.length) problems.push(`EMPTY  ${name}${doc.warning ? ` (${doc.warning})` : ''}`);
  for (const b of doc.blocks) {
    if (JUNK.some(r => r.test(b.text))) problems.push(`JUNK   ${name}: "${b.text.slice(0, 50)}"`);
    if (b.text.length < 15) problems.push(`TINY   ${name}: "${b.text}"`);
  }
}

console.log('type    files  blocks  time');
for (const [ext, s] of [...stats].sort()) console.log(`${ext.padEnd(7)} ${String(s.files).padStart(5)}  ${String(s.blocks).padStart(6)}  ${Math.round(s.ms)} ms`);
console.log(`\n${problems.length} problem(s)`);
console.log(problems.slice(0, 15).join('\n') || 'All clean.');
if (!ocr && problems.some(p => p.includes('needs OCR'))) console.log('\nRun with --ocr to read scanned PDFs through Docling.');
