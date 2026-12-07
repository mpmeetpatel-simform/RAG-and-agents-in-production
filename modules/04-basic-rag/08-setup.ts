// Create the tables
// Turn on pgvector and create two tables: documents (one row per file) and chunks (one row per chunk, with its vector).
// @manual Creates the tables in Postgres.
import { createTables, sql } from '../../lib/db.ts';

await createTables(); // see lib/db.ts: plain SQL, safe to run again
const [{ version }] = await sql`select extversion as version from pg_extension where extname = 'vector'`;
console.log(`pgvector ${version} is on.\n`);

for (const table of ['documents', 'chunks']) {
  const columns = await sql`select column_name, data_type, udt_name from information_schema.columns where table_name = ${table} order by ordinal_position`;
  console.log(`${table}`);
  for (const c of columns) console.log(`  ${c.column_name.padEnd(12)} ${c.data_type === 'USER-DEFINED' ? c.udt_name : c.data_type}`);
  console.log();
}
const [{ n }] = await sql`select count(*)::int as n from chunks`;
console.log(`${n} chunks stored so far.`);
process.exit(0);
