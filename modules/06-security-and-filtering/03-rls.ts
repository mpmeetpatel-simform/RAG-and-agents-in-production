// Row-Level Security
// Make Postgres itself filter by tenant. A query that forgets its WHERE still only sees the asking company's rows.
// @manual Turns on Row-Level Security in Postgres.
import { sql } from '../../lib/db.ts';

// A role for the app's searches. RLS applies to it; our admin user (the table owner) is not affected.
await sql`do $$ begin if not exists (select from pg_roles where rolname = 'rag_reader') then create role rag_reader; end if; end $$`;
await sql`grant select on documents, chunks to rag_reader`;
await sql`alter table chunks enable row level security`;
await sql`drop policy if exists tenant_isolation on chunks`;
await sql`create policy tenant_isolation on chunks for select to rag_reader
          using (tenant = current_setting('app.tenant', true) and (cardinality(groups) = 0 or groups && string_to_array(current_setting('app.groups', true), ',')))`;
console.log('RLS is on for chunks. The policy: tenant must match app.tenant, and groups must match app.groups (or be empty).\n');

// "Forgot the WHERE": count chunks per company, with no filter at all.
const asReader = (tenant: string | null, groups = '') => sql.begin(async tx => {
  await tx`set local role rag_reader`;
  if (tenant) await tx`select set_config('app.tenant', ${tenant}, true), set_config('app.groups', ${groups}, true)`;
  return tx`select tenant, count(*)::int as n, count(*) filter (where cardinality(groups) > 0)::int as restricted from chunks group by tenant order by tenant`;
});
const show = (rows: { tenant: string; n: number; restricted: number }[]) => rows.map(r => `${r.tenant}: ${r.n}${r.restricted ? ` (${r.restricted} restricted)` : ''}`).join(', ') || 'nothing';

console.log(`admin, no filter:              ${show(await sql`select tenant, count(*)::int as n, count(*) filter (where cardinality(groups) > 0)::int as restricted from chunks group by tenant order by tenant`)}`);
console.log(`rag_reader, tenant not set:    ${show(await asReader(null))}`);
console.log(`rag_reader as Globex employee: ${show(await asReader('globex'))}`);
console.log(`rag_reader as Globex HR:       ${show(await asReader('globex', 'hr'))}`);
console.log('\nSame query, no WHERE, and each one only sees its own rows. Forgetting to set the tenant shows nothing: a safe default.');
process.exit(0);
