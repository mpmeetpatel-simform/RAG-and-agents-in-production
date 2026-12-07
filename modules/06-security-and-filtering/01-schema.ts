// Who owns what
// Add tenant and groups to documents and chunks, fill them in, and ingest Globex's and Initech's files.
// @manual Changes the tables and ingests two more companies’ files.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from '../../lib/db.ts';
import { DOCS, ingestFile, listFiles } from '../../lib/ingest.ts';

const permissions: Record<string, string[]> = await readFile(join(DOCS, 'permissions.json'), 'utf8').then(JSON.parse);
for (const table of ['documents', 'chunks']) {
  await sql.unsafe(`alter table ${table} add column if not exists tenant text`);
  await sql.unsafe(`alter table ${table} add column if not exists groups text[] not null default '{}'`);
}
// Existing rows: the company is the first folder of the path; groups come from permissions.json.
await sql`update documents set tenant = split_part(path, '/', 1) where tenant is null`;
for (const [path, groups] of Object.entries(permissions)) await sql`update documents set groups = ${groups} where path = ${path}`;
await sql`update chunks c set tenant = d.tenant, groups = d.groups from documents d where d.id = c.document_id and (c.tenant is null or c.groups <> d.groups)`;
await sql`alter table chunks alter column tenant set not null`;
await sql`create index if not exists chunks_tenant on chunks (tenant)`;
console.log('Added tenant and groups. Restricted files:', Object.entries(permissions).map(([p, g]) => `${p} → ${g.join(', ')}`).join('; '));

console.log('\nIngesting the other companies (new documents get tenant and groups automatically):');
for (const tenant of ['globex', 'initech']) for (const file of await listFiles(join(DOCS, tenant))) {
  const r = await ingestFile(file);
  console.log(`  ${r.status.padEnd(8)} ${r.path}`);
}
const rows = await sql`select tenant, count(*)::int as chunks, count(*) filter (where cardinality(groups) > 0)::int as restricted from chunks group by tenant order by tenant`;
console.log('\ntenant     chunks   restricted');
for (const r of rows) console.log(`${r.tenant.padEnd(9)} ${String(r.chunks).padStart(7)}   ${String(r.restricted).padStart(10)}`);
process.exit(0);
