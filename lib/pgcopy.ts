// The Playground's second store for chapters 4 and 5: Postgres + pgvector, holding the same chunks and vectors
// as the chapter's Qdrant collection, in table chNN.chunks (ch04.chunks, ch05.chunks).
// They're copied from Qdrant, so nothing is embedded twice and both stores answer from exactly the same data.
// Before each search the copy is checked against Qdrant (ids, files, fingerprints) and made again if anything changed:
// chapter 5's uploads, edits and deletes show up in Postgres too.
import { sql, toVector } from './db.ts';
import { K, type Hit } from './rag.ts';
import type { Store } from './qdrant.ts';

/** The SQL each search sends. $1 is the question's vector. `<=>` is pgvector's cosine distance: 0 = same direction. */
export const searchSql = (table: string, k = K) => `select path, title, heading, page, content,
       1 - (embedding <=> $1::vector) as score  -- cosine similarity, like Qdrant's score
from ${table}
order by embedding <=> $1::vector                -- nearest first
limit ${k};`;

export function pgCopy(store: Store) {
  const schema = store.name, table = `${schema}.chunks`; // ch04.chunks
  let copied: string | null = null;                       // what the copy was made from, last time
  let busy: Promise<void> | null = null;                  // one copy at a time

  /** Ids, files and fingerprints in Qdrant now: if this changes, the copy is old. */
  const version = async () => (await store.all(false)).map(p => `${p.id} ${p.payload.path} ${p.payload.hash}`).sort().join('\n');

  async function copy(now: string) {
    const points = await store.all(true);
    await sql`create extension if not exists vector`;
    await sql.begin(async tx => {
      await tx.unsafe(`drop schema if exists ${schema} cascade`);
      await tx.unsafe(`create schema ${schema}`);
      await tx.unsafe(`create table ${table} (
        id text primary key, path text not null, title text, heading text, page int, content text not null,
        embedding vector not null
      )`);
      const rows = points.map(p => ({ id: String(p.id), path: p.payload.path, title: p.payload.title, heading: p.payload.heading, page: p.payload.page, content: p.payload.content, embedding: toVector(p.vector) }));
      for (let i = 0; i < rows.length; i += 100) await tx`insert into ${tx(schema)}.chunks ${tx(rows.slice(i, i + 100))}`;
    });
    copied = now;
  }

  /** Make sure Postgres holds what Qdrant holds. Returns how many chunks it holds. */
  async function sync() {
    while (busy) await busy;
    const now = await version();
    if (now !== copied) { busy = copy(now).finally(() => { busy = null; }); await busy; }
    return now ? now.split('\n').length : 0;
  }

  /** The k chunks nearest to the vector, as Postgres finds them. */
  async function nearest(vector: number[], k = K): Promise<Hit[]> {
    await sync();
    const rows = await sql.unsafe(searchSql(table, k), [toVector(vector)]);
    return rows.map((r: Omit<Hit, 'id'>, i: number) => ({ ...r, id: i + 1, score: Number(r.score) }));
  }

  return { table, sync, nearest, searchSql: (k = K) => searchSql(table, k) };
}
