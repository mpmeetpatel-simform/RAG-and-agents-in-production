// Versions
// Add version and status columns, then upload HR's new parental leave policy as version 2. Version 1 stays, marked superseded.
// @manual Changes the tables and uploads a new policy version.
import { join } from 'node:path';
import { sql } from '../../lib/db.ts';
import { DOCS, ingestFile } from '../../lib/ingest.ts';

await sql`alter table documents add column if not exists version int not null default 1`;
await sql`alter table documents add column if not exists status text not null default 'current'`;
await sql`alter table documents drop constraint if exists documents_path_key`; // a path can now have several versions…
await sql`create unique index if not exists documents_path_version on documents (path, version)`;
await sql`create unique index if not exists documents_one_current on documents (path) where status = 'current'`; // …but only one current
console.log('documents now has version and status. One current version per path.\n');

const update = join(DOCS, '..', 'updates', 'simform', 'leave-policy.docx');
const r = await ingestFile(update, { root: join(DOCS, '..', 'updates'), newVersion: true });
console.log(`Uploaded the new leave policy: ${r.status} (${r.chunks} chunks, ${r.embedded} embedded)\n`);

const rows = await sql`select d.version, d.status, count(c.id)::int as chunks from documents d left join chunks c on c.document_id = d.id
                       where d.path = 'simform/leave-policy.docx' group by d.id order by d.version`;
console.log('simform/leave-policy.docx');
for (const v of rows) console.log(`  v${v.version}  ${v.status.padEnd(10)}  ${v.chunks} chunks`);
process.exit(0);
