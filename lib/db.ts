// One Postgres connection pool for the whole course (the postgres npm package).
import './env.ts';
import postgres from 'postgres';

export const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://rag:rag@localhost:5433/rag';
/** Connection settings every pool in the course shares. */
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
