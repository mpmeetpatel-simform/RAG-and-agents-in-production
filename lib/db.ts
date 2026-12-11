// One Postgres connection pool for the whole course (the postgres npm package).
import './env.ts';
import postgres from 'postgres';

export const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://rag:rag@localhost:5433/rag';
/** Connection settings every pool in the course shares (lib/sheets.ts opens more). */
export const PG_OPTIONS = {
  unref_sockets: true,            // a step script exits when its work is done, without sql.end()
  onnotice: false,                // "relation already exists, skipping" and friends: not worth printing
  transform: { undefined: null }, // a missing value is sent as NULL
} as const;
const pool = postgres(DATABASE_URL, PG_OPTIONS);
/**
 * The client, typed so a row is `any`: each query says what it reads, like `rows.map((r: { id: number }) => …)`.
 * (The postgres package types a row as a plain record, which would turn every such line into a type error.)
 */
export type Sql = ((strings: TemplateStringsArray, ...values: unknown[]) => postgres.PendingQuery<any[]>) & {
  unsafe(query: string, params?: unknown[]): postgres.PendingQuery<any[]>;
  begin<R>(fn: (tx: Sql) => R | Promise<R>): Promise<Awaited<R>>;
} & typeof pool;
export const sql = pool as unknown as Sql;

/** pgvector reads vectors as text like "[0.1,0.2,0.3]". */
export const toVector = (v: number[]) => `[${v.join(',')}]`;

/**
 * The tables grow as the course goes on (chapter 5 adds versions, 6 adds tenant, 9 adds context).
 * Shared code asks which columns exist, so it works at every stage.
 */
// A “yes” is remembered for 2 seconds, so a search doesn't ask Postgres about its own schema every time.
// A “no” is checked again next time: a step may have just created the column or index.
const seen = new Map<string, { at: number; ok: boolean }>();
async function remember(key: string, check: () => Promise<boolean>) {
  const hit = seen.get(key);
  if (hit?.ok && Date.now() - hit.at < 2000) return true;
  const ok = await check();
  seen.set(key, { at: Date.now(), ok });
  return ok;
}

export const hasColumn = (table: string, column: string) => remember(`c:${table}.${column}`, async () =>
  !!(await sql`select 1 as ok from information_schema.columns where table_name = ${table} and column_name = ${column}`)[0]);

export const hasIndex = (name: string) => remember(`i:${name}`, async () => !!(await sql`select 1 as ok from pg_indexes where indexname = ${name}`)[0]);

/** The first table setup, from chapter 4. Safe to run again. */
export async function createTables() {
  await sql`create extension if not exists vector`;
  await sql`create table if not exists documents (
    id serial primary key,
    path text unique not null,          -- e.g. simform/leave-policy.docx
    title text,
    hash text not null                  -- fingerprint of the file, to skip files that didn't change
  )`;
  await sql`create table if not exists chunks (
    id bigserial primary key,
    document_id int not null references documents(id) on delete cascade,
    n int not null,                     -- position in the document
    heading text,                       -- e.g. "Parental Leave Policy › Eligibility"
    page int,
    content text not null,
    embedding vector(2560) not null     -- Qwen3-Embedding-4B gives 2560 numbers
  )`;
}
