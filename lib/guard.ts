// Chapter 6: the same chunks in two stores. Every chunk carries its file's `allowed` list (lib/access.ts).
//   Qdrant   (collection ch06)   the list sits in the payload. The search sends a filter with the vector:
//                                the code has to remember it, every time.
//   Postgres (schema ch06)       the list sits in a column. Row-Level Security makes the database check it itself,
//                                for anyone who logs in as simai_chat, even when the code forgets.
import postgres from 'postgres';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { embed } from './ai.ts';
import { allowedFor, chapterFiles } from './access.ts';
import { chunk, toEmbed } from './chunk.ts';
import { DATABASE_URL, PG_OPTIONS, sql, toVector, type Sql } from './db.ts';
import { DOCS, fileHash } from './ingest.ts';
import { parseFile } from './parse.ts';
import * as qdrant from './qdrant.ts';
import { doclingUp, K } from './rag.ts';
import { CH6 } from './space.ts';

export { CH6, K };
export type Found = { path: string; title: string; heading: string; page: number | null; content: string; allowed: string[]; score: number };
type Prepared = Omit<Found, 'allowed' | 'score'> & { vector: number[] };

/** Chapter 6 reads Simform's 60 files plus the shared drive (data/docs/drive): Leo's payslip, IT's admin runbook. Full paths. */
export const files = async () => chapterFiles().map(p => join(DOCS, p));

// ------------------------------------------------------------------ read, cut, embed: once for both stores

const CACHE = join(CH6.dir, 'chunks.json');

/** Every chunk with its vector, kept in data/large/ch06/ by each file's fingerprint (chapter 5's idea): a file is embedded
 *  again only when its bytes change, and the second store doesn't embed at all.
 *  The `allowed` lists are NOT kept here: each store reads them fresh from files.csv when it is filled. */
export async function prepare(onFile?: (path: string, chunks: number) => void): Promise<Prepared[]> {
  const cache: Record<string, { hash: string; chunks: Prepared[] }> = existsSync(CACHE) ? JSON.parse(await readFile(CACHE, 'utf8')) : {};
  const next: typeof cache = {};
  let ocr: boolean | undefined;
  for (const file of await files()) {
    const path = relative(DOCS, file), hash = await fileHash(file);
    if (cache[path]?.hash === hash) { next[path] = cache[path]!; continue; }
    const doc = await parseFile(file, { ocr: (ocr ??= await doclingUp()) }), chunks = chunk(doc);
    const vectors = chunks.length ? await embed(chunks.map(toEmbed)) : [];
    next[path] = { hash, chunks: chunks.map((c, n) => ({ path, title: doc.title, heading: c.heading, page: c.page ?? null, content: c.text, vector: vectors[n]! })) };
    onFile?.(path, chunks.length);
  }
  await mkdir(CH6.dir, { recursive: true });
  await writeFile(CACHE, JSON.stringify(next));
  return Object.values(next).flatMap(f => f.chunks);
}

// ------------------------------------------------------------------ way 1: Qdrant, a filter sent with every search

export const store = qdrant.collection(CH6.collection);

export async function fillQdrant(onFile?: (path: string, chunks: number) => void) {
  const chunks = await prepare(onFile);
  await store.drop();
  await store.createCollection(chunks[0]!.vector.length);
  await store.index('allowed'); // so the filter stays fast
  const points = chunks.map((c, n) => ({ id: qdrant.pointId(c.path, n), vector: c.vector,
    payload: { path: c.path, title: c.title, heading: c.heading, page: c.page, content: c.content, allowed: allowedFor(c.path), hash: '', n } }));
  for (let i = 0; i < points.length; i += 64) await store.upsert(points.slice(i, i + 64));
  return points.length;
}

/** What Qdrant gets with the vector: the chunk's `allowed` list must hold at least one of these keys. */
export const qdrantFilter = (keys: string[]) => ({ must: [{ key: 'allowed', match: { any: keys } }] });

/** The request each Qdrant search sends, as the app shows it: built by the same function the search uses. */
export const qdrantSent = (keys: string[] | null, k = K) =>
  `POST /collections/${store.name}/points/query\n` +
  JSON.stringify({ ...qdrant.searchRequest([], k, keys ? qdrantFilter(keys) : undefined), query: '[the question’s 2,560 numbers]' }, null, 2);

/** The K nearest chunks. keys = null: no filter (what SimAI v2 did). */
export async function searchQdrant(vector: number[], keys: string[] | null, k = K): Promise<Found[]> {
  const points = await store.nearest(vector, k, keys ? qdrantFilter(keys) : undefined);
  return points.map(p => ({ path: p.payload.path, title: p.payload.title, heading: p.payload.heading, page: p.payload.page, content: p.payload.content, allowed: p.payload.allowed ?? [], score: p.score }));
}

// ------------------------------------------------------------------ way 2: Postgres, a guard inside the database

/** The SQL that sets the table and its guard up. Shown in step 4, run by fillPostgres. */
export const SETUP = [
  `create schema ch06`,
  `create table ch06.chunks (
  id bigserial primary key, path text not null, title text, heading text, page int, content text not null,
  embedding vector(2560) not null,
  allowed text[] not null              -- who may see it: ['user:leo', 'role:hr']
)`,
  `alter table ch06.chunks enable row level security`,
  `create policy may_see on ch06.chunks for select
  using (allowed && string_to_array(current_setting('app.keys', true), ','))`,
  `grant usage on schema ch06 to simai_chat`,
  `grant select on ch06.chunks to simai_chat`,
];

/** The chat's own login: it can only read ch06.chunks, and the guard applies to it. The indexer keeps `rag`. */
export const CHAT_USER = 'simai_chat';
const chatUrl = () => { const u = new URL(DATABASE_URL); u.username = CHAT_USER; u.password = CHAT_USER; return u.toString(); };
let chatPool: Sql | null = null;
const chatDb = () => (chatPool ??= postgres(chatUrl(), PG_OPTIONS) as unknown as Sql);

export async function fillPostgres(onFile?: (path: string, chunks: number) => void) {
  const chunks = await prepare(onFile);
  await sql`create extension if not exists vector`;
  await sql.unsafe(`do $$ begin
    if not exists (select from pg_roles where rolname = '${CHAT_USER}') then create role ${CHAT_USER} login password '${CHAT_USER}'; end if;
  end $$`);
  await sql.begin(async tx => {
    await tx`drop schema if exists ch06 cascade`;
    for (const statement of SETUP) await tx.unsafe(statement);
    const rows = chunks.map(c => ({ path: c.path, title: c.title, heading: c.heading, page: c.page, content: c.content, embedding: toVector(c.vector), allowed: allowedFor(c.path) }));
    for (let i = 0; i < rows.length; i += 100) await tx`insert into ch06.chunks ${tx(rows.slice(i, i + 100))}`;
  });
  return chunks.length;
}

export type ConnectAs = typeof CHAT_USER | 'rag';

// The two statements every search runs, in one transaction, exactly as sent: values travel as $1, $2.
/** 1. The person's keys, for this transaction only. The table's rule (row-level security) reads them. */
export const SET_KEYS = `select set_config('app.keys', $1, true)`;
/** 2. The search. $1 = the question's vector. With the WHERE (the code's own filter), $2 = the keys. */
export const searchStatement = (filter: boolean, k = K) => [
  `select path, title, heading, page, content, allowed,`,
  `       1 - (embedding <=> $1::vector) as score`,
  `from ch06.chunks`,
  ...(filter ? [`where allowed && string_to_array($2, ',')`] : []),
  `order by embedding <=> $1::vector`,
  `limit ${k}`,
].join('\n');

/** What the app shows: the statements above, which login sends them, and what $1 and $2 are. */
export const searchSql = (filter: boolean, keys?: string[], as?: ConnectAs) => {
  const k = keys ? `'${keys.join(',')}'` : "the person's keys";
  return [
    ...(!as ? [] : [as === CHAT_USER ? `-- logged in as ${CHAT_USER} (SimAI's login): the table's rule applies` : `-- logged in as rag (an admin): admins skip the table's rule`]),
    `${SET_KEYS};`,
    `--   $1 = ${k}`,
    ``,
    `${searchStatement(filter)};`,
    `--   $1 = the question's 2,560 numbers${filter ? `\n--   $2 = ${k}` : `\n--   (no WHERE: the code forgot it)`}`,
  ].join('\n');
};

/** The K nearest chunks, as `as` sees them. `filter: false` is the code forgetting its WHERE. Logged in as `rag`
 *  (a superuser) the guard waves everything through; as simai_chat it still holds. */
export async function searchPostgres(vector: number[], keys: string[], o: { filter?: boolean; as?: ConnectAs } = {}, k = K): Promise<Found[]> {
  const { filter = true, as = CHAT_USER } = o;
  const db = as === 'rag' ? sql : chatDb(), v = toVector(vector);
  // SET can't take a parameter, so building it as text would invite SQL injection. set_config(…, true) takes one,
  // and `true` means: for this transaction only. The next question starts with no keys.
  const rows = await db.begin(async tx => {
    await tx.unsafe(SET_KEYS, [keys.join(',')]);
    return tx.unsafe(searchStatement(filter, k), filter ? [v, keys.join(',')] : [v]);
  });
  return rows.map((r: Found) => ({ ...r, score: Number(r.score) }));
}

// ------------------------------------------------------------------ the chapter's data: how much, and reset

export const counts = async () => ({
  qdrant: await store.count().catch(() => null),
  postgres: await sql`select count(*)::int as n from ch06.chunks`.then(r => r[0]!.n as number, () => null),
});

export async function reset(which: 'qdrant' | 'postgres' | 'all' = 'all') {
  if (which !== 'postgres') await store.drop();
  if (which !== 'qdrant') await sql`drop schema if exists ch06 cascade`;
  if (which === 'all') await rm(CH6.dir, { recursive: true, force: true });
}
