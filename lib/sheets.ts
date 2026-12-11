// Spreadsheets as SQL tables (chapter 11), so an agent can count and compare exactly instead of guessing.
//
//   data/docs/simform/sick-days-2026-q1.xlsx  →  table sheets_simform.sick_days_2026_q1
//
// Each company gets its own schema and its own read-only database user. The agent's SQL runs logged in as that user,
// so it can only read that company's tables, and can't change anything.
import postgres from 'postgres';
import { readdir, readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import * as XLSX from 'xlsx';
import { DATABASE_URL, PG_OPTIONS, sql, type Sql } from './db.ts';
import { DOCS } from './ingest.ts';

const name = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'col';
export const schemaFor = (tenant: string) => `sheets_${name(tenant)}`;

/** Load every public spreadsheet of every company into Postgres. Safe to run again. Returns the tables made. */
export async function loadSheets(root = DOCS) {
  const permissions: Record<string, string[]> = await readFile(join(root, 'permissions.json'), 'utf8').then(JSON.parse, () => ({}));
  const made: { tenant: string; table: string; rows: number; columns: string[] }[] = [];
  for (const tenant of (await readdir(root, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name)) {
    const schema = schemaFor(tenant), role = `${schema}_reader`;
    // Start clean each time: this schema only holds copies of the spreadsheets.
    await sql.unsafe(`drop schema if exists ${schema} cascade`);
    await sql.unsafe(`create schema ${schema}`);
    await sql.unsafe(`do $$ begin create role ${role} nologin; exception when duplicate_object then null; end $$`);
    await sql.unsafe(`grant usage on schema ${schema} to ${role}`);
    for (const file of (await readdir(join(root, tenant))).filter(f => ['.csv', '.xlsx'].includes(extname(f)))) {
      if (permissions[`${tenant}/${file}`]?.length) continue; // restricted (like salary bands): never in reach of SQL
      const bytes = await readFile(join(root, tenant, file));
      const wb = extname(file) === '.csv' ? XLSX.read(new TextDecoder().decode(bytes), { type: 'string', raw: true }) : XLSX.read(bytes, { type: 'array' });
      for (const sheet of wb.SheetNames) {
        const [header, ...rows] = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets[sheet]!, { header: 1 }).filter(r => r.length);
        if (!header || !rows.length) continue;
        const table = name(basename(file, extname(file)) + (wb.SheetNames.length > 1 ? `_${sheet}` : ''));
        const columns = header.map(h => name(String(h)));
        // A column is numeric if every value in it is a number (CSV gives text, so "60" counts too).
        const isNumber = (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()));
        const numeric = columns.map((_, i) => rows.every(r => r[i] === undefined || r[i] === '' || isNumber(r[i])));
        await sql.unsafe(`create table ${schema}.${table} (${columns.map((c, i) => `"${c}" ${numeric[i] ? 'numeric' : 'text'}`).join(', ')})`);
        for (const r of rows) await sql.unsafe(`insert into ${schema}.${table} values (${columns.map((_, i) => `$${i + 1}`).join(', ')})`, columns.map((_, i) => (r[i] === undefined || r[i] === '' ? null : r[i])) as (string | number | null)[]);
        await sql.unsafe(`grant select on ${schema}.${table} to ${role}`);
        made.push({ tenant, table, rows: rows.length, columns });
      }
    }
  }
  return made;
}

/** "table(column type, …)" for every table one company may query. This is what the agent is told. */
export async function describeTables(tenant: string): Promise<string> {
  const rows = await sql`select table_name, string_agg(column_name || ' ' || data_type, ', ' order by ordinal_position) as cols
    from information_schema.columns where table_schema = ${schemaFor(tenant)} group by table_name order by table_name`;
  return rows.map((r: { table_name: string; cols: string }) => `${r.table_name}(${r.cols})`).join('\n');
}

/**
 * A connection that logs in as the company's reader: its own key. Switching the admin connection to that role
 * is not enough, because the query itself could switch back with "reset role".
 */
const readers = new Map<string, Promise<Sql>>();
function readerFor(tenant: string) {
  const role = `${schemaFor(tenant)}_reader`;
  let reader = readers.get(role);
  if (!reader) {
    reader = sql.unsafe(`alter role ${role} login password '${role}'`).then(() => {
      const url = new URL(DATABASE_URL);
      url.username = url.password = role;
      return postgres(url.href, { ...PG_OPTIONS, max: 2 }) as unknown as Sql;
    });
    reader.catch(() => readers.delete(role));
    readers.set(role, reader);
  }
  return reader;
}

/** Run one query as the company's read-only user: its own tables only, no changes, at most 2 seconds, 50 rows. */
export async function runSql(tenant: string, query: string): Promise<Record<string, unknown>[]> {
  const one = query.trim().replace(/;+$/, '');
  if (one.includes(';')) throw new Error('One query at a time, without semicolons.');
  const reader = await readerFor(tenant);
  return reader.begin(async tx => {
    await tx`set transaction read only`;
    await tx.unsafe(`set local search_path = ${schemaFor(tenant)}`);
    await tx`set local statement_timeout = 2000`;
    return (await tx.unsafe(one)).slice(0, 50);
  }) as Promise<Record<string, unknown>[]>;
}
