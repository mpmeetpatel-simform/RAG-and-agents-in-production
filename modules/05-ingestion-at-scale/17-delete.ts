// Deletes reach the vectors
// Add a file, ingest it, delete the file, then sync: the document and all its chunks are gone, and nothing is orphaned.
// @manual Adds a file to the database, then deletes it.
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from '../../lib/db.ts';
import { DOCS, ingestFile, listFiles } from '../../lib/ingest.ts';

const LARGE = join(DOCS, '..', 'large');
const temp = join(DOCS, 'simform', 'temporary-notice.md');
await writeFile(temp, '# Temporary notice\n\n## Office closed\nThe Amsterdam office is closed on Friday for maintenance.\n');
await ingestFile(temp);
console.log('Ingested temporary-notice.md. Now the file is deleted from the folder.\n');
await rm(temp);

// Sync: every document whose file no longer exists is deleted (its chunks go with it: on delete cascade).
const onDisk = new Set([...(await listFiles(DOCS)).map(f => f.slice(DOCS.length + 1)), ...(await listFiles(LARGE).catch(() => [])).map(f => f.slice(LARGE.length + 1))]);
const inDb = await sql`select distinct path from documents`;
const gone = inDb.map((r: { path: string }) => r.path).filter((p: string) => !onDisk.has(p));
for (const path of gone) {
  const [{ chunks }] = await sql`select count(*)::int as chunks from chunks c join documents d on d.id = c.document_id where d.path = ${path}`;
  await sql`delete from documents where path = ${path}`;
  await sql`delete from ingest_files where path = ${path}`.catch(() => {});
  console.log(`Deleted ${path} and its ${chunks} chunks.`);
}
const [{ orphans }] = await sql`select count(*)::int as orphans from chunks c left join documents d on d.id = c.document_id where d.id is null`;
console.log(`\nChunks without a document: ${orphans}. Run this sync after every import, or on a schedule.`);
process.exit(0);
