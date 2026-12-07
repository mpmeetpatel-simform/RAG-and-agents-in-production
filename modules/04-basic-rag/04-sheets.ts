// A row needs its header
// A bare row means nothing on its own. Write each row with its column names, so it reads like a sentence.
import { readFile } from 'node:fs/promises';
import * as XLSX from 'xlsx';
import { parseSheet } from '../../lib/parse.ts';

const bytes = await readFile('data/docs/acme/benefits-overview.xlsx');
const sheet = XLSX.read(bytes).Sheets[XLSX.read(bytes).SheetNames[0]!]!;

console.log('— a row as it is stored —');
console.log(XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 })[3]!.join(' | '), '   ← €40 of what?\n');

console.log('— each row with its header —');
for (const b of parseSheet(bytes, 'Benefits overview').blocks) console.log(`  ${b.text}`);
