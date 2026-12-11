// ① Read a file
// Leo's answer is in the handbook, a PDF. Read it into plain text, and keep each section's heading and page.
// Try others: node modules/05-basic-rag/01-read-a-file.ts data/docs/simform/leave-policy.docx
import { parseFile } from '../../lib/parse.ts';

const file = process.argv[2] ?? 'data/docs/simform/employee-handbook-2026.pdf';
const doc = await parseFile(file);

console.log(`${doc.title}: ${doc.blocks.length} blocks\n`);
for (const b of doc.blocks) console.log(`${b.heading.at(-1)}${b.page ? `  (page ${b.page})` : ''}\n    ${b.text.slice(0, 90)}${b.text.length > 90 ? '…' : ''}`);
if (doc.warning) console.log(`\n${doc.warning}`);
console.log('\nPDF, Word, web page or sheet: every reader gives back the same shape. Text, heading, page.');
