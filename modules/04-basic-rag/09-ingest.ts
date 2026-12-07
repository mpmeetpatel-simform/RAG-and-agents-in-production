// Ingest Acme's files
// Parse, chunk, embed and save every file. Run it twice: the second time, unchanged files are skipped.
// @manual Takes a few minutes: parses, chunks and embeds every file.
import { join } from 'node:path';
import { createTables, sql } from '../../lib/db.ts';
import { DOCS, ingestFile, listFiles } from '../../lib/ingest.ts';

await createTables();
const ocr = await fetch(`${process.env.DOCLING_URL ?? 'http://localhost:5001'}/health`).then(r => r.ok, () => false);
console.log(ocr ? 'Docling is up: scanned PDFs will be OCR\'d.\n' : 'Docling is not running: scanned PDFs will be skipped.\n');

const started = performance.now();
const counts = { added: 0, updated: 0, skipped: 0, empty: 0 };
for (const file of await listFiles(join(DOCS, 'acme'))) {
  const r = await ingestFile(file, { ocr });
  counts[r.status]++;
  if (r.status !== 'skipped') console.log(`${r.status.padEnd(8)} ${r.path.padEnd(48)} ${String(r.chunks).padStart(3)} chunks  ${Math.round(r.ms)} ms${r.warning ? `  ⚠ ${r.warning}` : ''}`);
}
const [{ docs, chunks }] = await sql`select (select count(*) from documents)::int as docs, (select count(*) from chunks)::int as chunks`;
console.log(`\n${counts.added} added, ${counts.updated} updated, ${counts.skipped} unchanged, ${counts.empty} empty · ${((performance.now() - started) / 1000).toFixed(1)} s`);
console.log(`Database: ${docs} documents, ${chunks} chunks.`);
process.exit(0);
