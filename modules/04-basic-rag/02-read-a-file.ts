// Read one file
// Any Acme file, read two ways: the simple way (what the file gives you) and the clean way (lib/parse.ts).
// Try others: node modules/04-basic-rag/02-read-a-file.ts data/docs/acme/it-helpdesk-guide.html
import { naiveRead, parseFile } from '../../lib/parse.ts';

const file = process.argv[2] ?? 'data/docs/acme/employee-handbook-2026.pdf';

console.log(`— ${file}: the simple read —`);
const lines = (await naiveRead(file)).split('\n').map(l => l.trim()).filter(Boolean);
console.log(lines.slice(0, 12).join('\n') || '(nothing)', lines.length > 12 ? `\n… ${lines.length - 12} more lines` : '');

const parsed = await parseFile(file);
console.log(`\n— the clean read: ${parsed.blocks.length} blocks —`);
for (const b of parsed.blocks.slice(0, 6)) console.log(`${[...new Set(b.heading)].join(' › ')}${b.page ? `, page ${b.page}` : ''}\n    ${b.text.slice(0, 100)}`);
if (parsed.warning) console.log(`\n${parsed.warning}`);
console.log('\nEvery block has the same shape, whatever the file type: text, heading, page.');
