// Spreadsheets as SQL tables
// Load every spreadsheet into Postgres, then answer “most sick days per person” with one exact query, no LLM.
// @manual Loads every spreadsheet into Postgres.
import { loadSheets, runSql } from '../../lib/sheets.ts';

const tables = await loadSheets();
console.log('Loaded (confidential sheets are skipped):');
for (const t of tables) console.log(`  sheets_${t.tenant}.${t.table.padEnd(22)} ${String(t.rows).padStart(3)} rows   ${t.columns.join(', ')}`);

const query = `select s.department, s.total as sick_days, o.people, round(s.total / o.people, 2) as per_person, o.head
from sick_days_2026_q1 s join org_chart o on o.department = s.department
order by per_person desc`;
console.log(`\n${query}\n`);
console.table(await runSql('simform', query));

console.log('This runs logged in as a read-only user that only sees Simform\'s tables. Try to break out:');
for (const bad of ['delete from org_chart', 'select * from sheets_globex.org_chart', 'reset role; select * from public.chunks'])
  await runSql('simform', bad).then(() => console.log(`  ${bad}  → allowed?!`), e => console.log(`  ${bad}  → refused: ${(e as Error).message}`));
process.exit(0);
