// The whole schema, as it is now
// Chapters 4–6 each added something: tables, versions, tenants, groups. Print every table, column and index in one place.
import { sql } from '../../lib/db.ts';

const tables = await sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`;
for (const { t } of tables) {
  const [{ n }] = await sql.unsafe(`select count(*)::int as n from "${t}"`);
  const cols = await sql`select column_name as c, format_type(a.atttypid, a.atttypmod) as type
    from information_schema.columns ic join pg_attribute a on a.attrelid = ${t}::regclass and a.attname = ic.column_name
    where ic.table_name = ${t} order by ic.ordinal_position`;
  console.log(`\n${t}  (${n.toLocaleString('en')} rows)`);
  for (const { c, type } of cols) console.log(`  ${c.padEnd(18)} ${type}`);
  const idx = await sql`select indexname as name, indexdef as def from pg_indexes where tablename = ${t} and indexname not like '%_pkey'`;
  for (const { name, def } of idx) console.log(`  index ${name}: ${def.replace(/^.*USING /, 'using ')}`);
  const [{ rls }] = await sql`select relrowsecurity as rls from pg_class where oid = ${t}::regclass`;
  if (rls) console.log('  row-level security: on');
}
const [{ size }] = await sql`select pg_size_pretty(pg_total_relation_size('chunks')) as size`;
console.log(`\nchunks takes ${size} on disk, vectors and indexes included. Text, metadata, permissions and vectors: one database.`);
process.exit(0);
