// Does everything fit in the prompt?
// Count the tokens in all of Acme's files and compare with a context window. Then count what pasting them all would cost every day.
import { glob, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tokens } from '../../lib/chunk.ts';
import { DOCS, listFiles } from '../../lib/ingest.ts';
import { parseFile } from '../../lib/parse.ts';

let total = 0;
const sizes: [string, number][] = [];
for (const path of await listFiles(`${DOCS}/acme`)) {
  const doc = await parseFile(path);
  const n = tokens(doc.blocks.map(b => b.text).join('\n'));
  sizes.push([relative(DOCS, path), n]);
  total += n;
}
sizes.sort((a, b) => b[1] - a[1]);
console.log(`Acme: ${sizes.length} files, about ${total.toLocaleString('en')} tokens (4 characters ≈ 1 token).`);
console.log('Biggest:');
for (const [path, n] of sizes.slice(0, 5)) console.log(`  ${path.padEnd(40)} ${n.toLocaleString('en').padStart(7)} tokens`);

// Legal's 2,000-file intranet archive is generated in chapter 5. If it's there, count it too; if not, estimate from its size on disk.
const LARGE = join(DOCS, '..', 'large');
const archive = existsSync(LARGE) ? (await Promise.all((await Array.fromAsync(glob('**/*.{md,txt,html}', { cwd: LARGE }))).map(f => readFile(join(LARGE, f), 'utf8')))).reduce((n, t) => n + tokens(t), 0) : 0;
const company = total + archive;
if (archive) console.log(`Plus Legal's archive: about ${archive.toLocaleString('en')} tokens. Together: ${company.toLocaleString('en')}.`);

// A context window is how many tokens a model reads per request: question + everything pasted + its answer.
console.log('\nWould it fit?');
for (const window of [8_192, 128_000, 400_000, 1_000_000])
  console.log(`  ${window.toLocaleString('en').padStart(9)}-token window: Acme's policies ${total <= window ? 'fit' : 'don\'t fit'}${archive ? `; with the archive ${company <= window ? `fits (${Math.round((company / window) * 100)}% full)` : `${(company / window).toFixed(1)}× too big`}` : ''}`);

// Even when it fits, the model reads (and you pay for) every token, every question, and gets slower and less accurate with more.
const people = 400, questionsEach = 3, perQuestion = 1_500; // 5 chunks of ~300 tokens
console.log(`\n${people} people × ${questionsEach} questions a day:`);
console.log(`  paste all policies into every question: ${(total * people * questionsEach).toLocaleString('en').padStart(12)} tokens read per day`);
if (archive) console.log(`  paste everything, archive too:           ${(company * people * questionsEach).toLocaleString('en').padStart(12)} (if it fit at all)`);
console.log(`  paste only the 5 chunks that answer it:  ${(perQuestion * people * questionsEach).toLocaleString('en').padStart(12)}`);
console.log('\nThe policies alone fit. A real company\'s files don\'t, and every pasted token is paid for, every time.');
process.exit(0);
