// Qdrant: the vector database for basic RAG (chapter 3). It keeps every chunk's vector next to its text,
// and finds the vectors nearest to a question's. Plain HTTP + JSON, so every request is easy to read
// (https://api.qdrant.tech). Later chapters move to Postgres + pgvector.
//
// Each chapter has its own collection (lib/space.ts): collection('ch04') gives chapter 4's.
// The functions exported below work on chapter 3's, “ch03”.
import './env.ts';
import { createHash } from 'node:crypto';
import { CH3 } from './space.ts';

export const QDRANT_URL = process.env.QDRANT_URL ?? 'http://localhost:6333';

/** What Qdrant keeps next to each vector. */
export type Payload = { path: string; title: string; heading: string; page: number | null; content: string; hash: string; n: number; allowed?: string[] }; // allowed: chapter 5
export type Point = { id: string; vector: number[]; payload: Payload };

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${QDRANT_URL}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    .catch(() => { throw new Error(`Qdrant isn't reachable at ${QDRANT_URL}. Start it on the app's Setup page.`); });
  const json = (await res.json().catch(() => ({}))) as { result?: T; status?: { error?: string } | string };
  if (!res.ok) throw new Error(`Qdrant ${method} ${path}: ${typeof json.status === 'object' ? json.status?.error : res.statusText}`);
  return json.result as T;
}

/** Qdrant wants a number or a UUID as id. A hash of file + position: the same chunk always gets the same id. */
export function pointId(path: string, n: number) {
  const h = createHash('sha1').update(`${path}#${n}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** The search request: “the k points nearest to this vector, with their text”. A filter (chapter 5) travels with it:
 *  Qdrant then only looks at the points that pass it. */
export const searchRequest = (vector: number[], k: number, filter?: object) => ({ query: vector, limit: k, with_payload: true, ...(filter ? { filter } : {}) });

/** One collection (like a table) and everything the course does with it. */
export function collection(name: string) {
  const at = `/collections/${name}`;
  const exists = async () => (await call<{ exists: boolean }>('GET', `${at}/exists`)).exists;

  /** Create the collection once: vectors of `size` numbers, compared by cosine. Returns false if it was already there
   *  (also when another worker created it a moment ago: two first files, at the same time). */
  async function createCollection(size: number) {
    if (await exists()) return false;
    try { await call('PUT', at, { vectors: { size, distance: 'Cosine' } }); }
    catch (e) { if (/already exists/i.test((e as Error).message)) return false; throw e; }
    await call('PUT', `${at}/index?wait=true`, { field_name: 'path', field_schema: 'keyword' }); // quick per-file lookups
    await call('PUT', `${at}/index?wait=true`, { field_name: 'hash', field_schema: 'keyword' }); // and per-content (chapter 4)
    return true;
  }

  /** How many chunks are stored (0 if there is no collection yet). */
  const count = async (filter?: object) => ((await exists()) ? (await call<{ count: number }>('POST', `${at}/points/count`, { exact: true, filter })).count : 0);

  const fileFilter = (path: string, hash?: string) => ({ must: [{ key: 'path', match: { value: path } }, ...(hash ? [{ key: 'hash', match: { value: hash } }] : [])] });
  const contentFilter = (hash: string, path?: string) => ({ must: [{ key: 'hash', match: { value: hash } }, ...(path ? [{ key: 'path', match: { value: path } }] : [])] });

  return {
    name, exists, createCollection, count,
    /** Is this exact version of the file stored already? */
    hasFile: async (path: string, hash: string) => (await count(fileFilter(path, hash))) > 0,
    /** Remove every chunk of one file (before saving a new version of it). */
    deleteFile: (path: string) => call('POST', `${at}/points/delete?wait=true`, { filter: fileFilter(path) }),
    upsert: (points: Point[]) => call('PUT', `${at}/points?wait=true`, { points }),
    // Chapter 4 keeps one set of chunks per content (fingerprint), however many file names share it.
    /** Remove the chunks of one content, when no file has it any more. */
    deleteContent: (hash: string) => call('POST', `${at}/points/delete?wait=true`, { filter: contentFilter(hash) }),
    /** Chunks that cite file `from` now cite file `to` (a copy with the same bytes, still there). */
    renameContent: (hash: string, from: string, to: string) =>
      call('POST', `${at}/points/payload?wait=true`, { payload: { path: to }, filter: contentFilter(hash, from) }),
    async nearest(vector: number[], k = 5, filter?: object) {
      return (await call<{ points: { id: string; score: number; payload: Payload }[] }>('POST', `${at}/points/query`, searchRequest(vector, k, filter))).points;
    },
    /** Every point, page by page. `vectors: false` reads only ids and payloads (quick). */
    async all(vectors = true) {
      if (!(await exists())) return [];
      const points: Point[] = [];
      let offset: string | number | null = null;
      do {
        const page: { points: Point[]; next_page_offset: string | number | null } = await call('POST', `${at}/points/scroll`, { limit: 256, offset, with_payload: true, with_vector: vectors });
        points.push(...page.points);
        offset = page.next_page_offset;
      } while (offset !== null && offset !== undefined);
      return points;
    },
    /** A keyword index on one payload field, so filters on it stay fast (chapter 5: `allowed`). */
    index: (field: string) => call('PUT', `${at}/index?wait=true`, { field_name: field, field_schema: 'keyword' }),
    /** The whole collection, gone (a chapter's reset). */
    drop: async () => { if (await exists()) await call('DELETE', at); },
  };
}
export type Store = ReturnType<typeof collection>;

/** Chapter 3's collection. */
export const ch3 = collection(process.env.QDRANT_COLLECTION ?? CH3.collection);
export const COLLECTION = ch3.name;
export const { exists, createCollection, count, hasFile, deleteFile, upsert, nearest } = ch3;
