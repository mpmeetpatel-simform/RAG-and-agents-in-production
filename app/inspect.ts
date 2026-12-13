// What the step workbench shows next to the code: the real database and the real queues, as they are right now.
import type { Redis } from 'ioredis';
import { sql } from '../lib/db.ts';
import { connectRedis } from '../lib/redis.ts';

export type Column = { name: string; type: string; key?: 'pk' | 'fk'; ref?: string };
export type Table = { name: string; rows: number; rls: boolean; columns: Column[]; indexes: { name: string; kind: string }[] };

const KIND: Record<string, string> = { hnsw: 'Fast vector search (HNSW) on', ivfflat: 'Fast vector search (IVFFlat) on', btree: 'Fast lookup by', gin: 'Fast lookup by' };

// The database grows as the course goes on. A step shows it as it is at that step's module, so chapter 4 sees
// the 2 tables it made, not the columns that later chapters add.
const ADDED_IN: Record<string, number> = {
  ingest_files: 6, boilerplate: 9, traces: 11, quarantine: 11,
  'chunks.tenant': 7, 'chunks.groups': 7, 'chunks.rls': 7, 'chunks.context': 10,
  'documents.tenant': 7, 'documents.groups': 7, 'documents.version': 6, 'documents.status': 6,
  chunks_hnsw: 9, chunks_ivf: 9, chunks_tenant: 7, documents_path_version: 6, documents_one_current: 6, chunks_fts: 10,
};
const at = (upto: number, name: string) => (ADDED_IN[name] ?? 0) <= upto;

/** The course's own tables, in every schema: chapter 6 keeps its tables in schema ch06 (lib/space.ts).
 *  A table outside public is named with its schema: “ch06.chunks”. `ref` is the name, quoted, ready for SQL. */
async function userTables(): Promise<{ oid: number; name: string; ref: string; rls: boolean }[]> {
  const rows = await sql`
    select c.oid::int as oid, n.nspname as schema, c.relname as table, c.relrowsecurity as rls
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname not like 'pg\\_%' and c.relkind in ('r', 'p')
    order by n.nspname <> 'public', n.nspname, c.relname`;
  const q = (s: string) => `"${s.replaceAll('"', '""')}"`;
  return rows.map((r: { oid: number; schema: string; table: string; rls: boolean }) =>
    ({ oid: r.oid, name: r.schema === 'public' ? r.table : `${r.schema}.${r.table}`, ref: `${q(r.schema)}.${q(r.table)}`, rls: r.rls }));
}

/** Every table as of chapter `upto`: columns with their keys, indexes, row-level security, and how many rows. */
export async function dbSnapshot(upto = 99): Promise<{ tables: Table[]; extensions: string[] }> {
  const tables = await userTables();
  const oids = tables.map(t => t.oid);
  const columns = oids.length ? await sql`
    select a.attrelid::int as oid, a.attname as name, format_type(a.atttypid, a.atttypmod) as type
    from pg_attribute a where a.attrelid = any(${oids}::oid[]) and a.attnum > 0 and not a.attisdropped order by a.attnum` : [];
  const keys = oids.length ? await sql`
    select conrelid::int as oid, contype as type, pg_get_constraintdef(oid) as def
    from pg_constraint where conrelid = any(${oids}::oid[]) and contype in ('p', 'f')` : [];
  const indexes = oids.length ? await sql`
    select indrelid::int as oid, c.relname as name, pg_get_indexdef(indexrelid) as def
    from pg_index join pg_class c on c.oid = indexrelid where indrelid = any(${oids}::oid[])` : [];
  const extensions = (await sql`select extname from pg_extension where extname <> 'plpgsql' order by 1`).map((e: { extname: string }) => e.extname);
  const out: Table[] = [];
  for (const t of tables.filter(t => at(upto, t.name))) {
    const [{ n }] = await sql.unsafe(`select count(*)::int as n from ${t.ref}`);
    const cols: Column[] = columns.filter((c: { oid: number }) => c.oid === t.oid).filter((c: { name: string }) => at(upto, `${t.name}.${c.name}`)).map((c: { name: string; type: string }) => ({ name: c.name, type: c.type }));
    for (const k of keys.filter((k: { oid: number }) => k.oid === t.oid)) {
      // "PRIMARY KEY (id)" or "FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE"
      const names = (k.def.match(/KEY \(([^)]+)\)/)?.[1] ?? '').split(',').map((s: string) => s.trim());
      const ref = k.def.match(/REFERENCES (\w+)/)?.[1];
      for (const c of cols) if (names.includes(c.name)) Object.assign(c, k.type === 'p' ? { key: 'pk' } : { key: 'fk', ref });
    }
    const idx = indexes.filter((i: { oid: number; name: string }) => i.oid === t.oid && !/_pkey$/.test(i.name) && at(upto, i.name))
      .map((i: { name: string; def: string }) => ({ name: i.name, kind: describeIndex(i.def) }));
    out.push({ name: t.name, rows: n, rls: t.rls && at(upto, `${t.name}.rls`), columns: cols, indexes: idx });
  }
  return { tables: out, extensions };
}

/** An index in plain words: "CREATE INDEX … USING hnsw (((embedding)::halfvec(2560)) halfvec_cosine_ops)" → "Fast vector search (HNSW) on embedding". */
function describeIndex(def: string) {
  const m = def.match(/USING (\w+) \(/);
  if (!m) return def;
  let depth = 1, i = m.index! + m[0].length, inside = '';
  for (; i < def.length && depth; i++) { if (def[i] === '(') depth++; if (def[i] === ')') depth--; if (depth) inside += def[i]; }
  const cols = inside.replace(/::\w+\(\d+\)/g, '').replace(/ \w+_ops|"|\(|\)/g, '').split(',').map(s => s.trim()).filter(Boolean);
  const where = def.match(/WHERE \((.+)\)$/)?.[1]?.replace(/::text/g, '').replace(/[()]/g, '');
  if (/UNIQUE/.test(def)) return `One row per ${cols.join(' + ')}${where ? `, among rows where ${where}` : ''}`;
  return `${KIND[m[1]!] ?? m[1]} ${cols.join(', ')}${where ? `, only where ${where}` : ''}`;
}

/** One stored value, ready to draw: a vector as its numbers, a list as its items, long text shortened. */
export type Cell = string | null | { vector: number[] } | { list: string[] };

/** Rows of one table, newest first, as they are stored. `offset` pages through them; `full` keeps long text whole. */
export async function sampleRows(table: string, upto = 99, o: { offset?: number; limit?: number; full?: boolean } = {}) {
  const found = (await userTables()).find(t => t.name === table);
  if (!found) throw new Error(`No table called ${table}`);
  const rows = await sql.unsafe(`select * from ${found.ref} order by 1 desc limit ${Math.min(50, o.limit ?? 5)} offset ${Math.max(0, Math.floor(o.offset ?? 0))}`);
  const show = (v: unknown): Cell => {
    if (v === null || v === undefined) return null;
    if (v instanceof Date) return v.toISOString().slice(0, 16).replace('T', ' ');
    if (typeof v === 'string' && /^\[-?\d/.test(v)) return { vector: v.slice(1, -1).split(',').map(x => Math.round(Number(x) * 1000) / 1000) }; // pgvector sends "[0.1,0.2,…]"
    if (Array.isArray(v)) return { list: v.map(String) };
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return o.full || s.length <= 160 ? s : `${s.slice(0, 157)}…`;
  };
  const columns = rows.length ? Object.keys(rows[0]).filter(c => at(upto, `${table}.${c}`)) : [];
  return { columns, rows: rows.map((r: Record<string, unknown>) => columns.map(c => show(r[c]))) };
}

// BullMQ keeps each queue under <prefix>:<name>:… keys (chapter 5's: ch05:index:…): lists for waiting and running jobs, sorted sets for the rest.
let redis: Redis | null = null;
export async function queueSnapshot() {
  redis ??= connectRedis();
  const metas = await redis.keys('*:*:meta');
  const names = [...new Set(metas.map(k => k.slice(0, -5)).filter(k => k.split(':').length === 2))].sort();
  return Promise.all(names.map(async name => {
    const k = (s: string) => `${name}:${s}`;
    const [waiting, active, delayed, prioritized, completed, failed] = await Promise.all([
      redis!.llen(k('wait')), redis!.llen(k('active')), redis!.zcard(k('delayed')),
      redis!.zcard(k('prioritized')), redis!.zcard(k('completed')), redis!.zcard(k('failed')),
    ]);
    return { name, waiting: waiting! + prioritized!, active: active!, retrying: delayed!, done: completed!, failed: failed! };
  }));
}
