// The status table
// Create ingest_files: one row per file, saying which stage it's at. Progress, failures and resuming all come from it.
// @manual Creates a table in Postgres.
import { sql } from '../../lib/db.ts';
import { createStatusTable, stageCounts } from '../../lib/pipeline.ts';

await createStatusTable();
const columns = await sql`select column_name, data_type from information_schema.columns where table_name = 'ingest_files' order by ordinal_position`;
console.log('ingest_files');
for (const c of columns) console.log(`  ${c.column_name.padEnd(11)} ${c.data_type}`);
console.log('\nFiles per stage:', await stageCounts());
console.log('\nUseful queries:');
console.log("  select stage, count(*) from ingest_files group by stage;");
console.log("  select path, error from ingest_files where stage = 'failed';");
process.exit(0);
