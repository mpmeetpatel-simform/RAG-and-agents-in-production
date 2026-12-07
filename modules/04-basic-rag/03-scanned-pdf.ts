// Scanned PDFs need OCR
// The overtime policy is a scan: no text inside. Docling reads the picture (OCR) and gives the text back.
//
// Needs: Docling. Start it on the app's Setup page (the first start downloads the OCR models: give it a few minutes).
import { readFile } from 'node:fs/promises';
import { parsePdf, parseWithDocling } from '../../lib/parse.ts';

const file = 'data/docs/acme/overtime-policy.pdf';
const bytes = await readFile(file);

const plain = await parsePdf(bytes);
console.log(`plain text extraction: ${plain.blocks.length} blocks ${plain.scanned ? '(scanned: there is no text in this PDF)' : ''}`);

const started = performance.now();
try {
  const ocr = await parseWithDocling(bytes, 'overtime-policy.pdf');
  console.log(`with OCR (Docling):    ${ocr.blocks.length} blocks in ${((performance.now() - started) / 1000).toFixed(1)} s\n`);
  for (const b of ocr.blocks) console.log(`  ${b.heading.at(-1)?.padEnd(24)} ${b.text}`);
  console.log('\nOCR is much slower than reading text, so we only use it when a PDF has no text.');
} catch (e) {
  console.log(`\nDocling isn't reachable (${(e as Error).message}).\nStart it on the app's Setup page.`);
}
