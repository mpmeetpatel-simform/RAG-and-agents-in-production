// Qdrant: the vector database for basic RAG (chapter 4). It keeps every chunk's vector next to its text,
// and finds the vectors nearest to a question's. Plain HTTP + JSON, so every request is easy to read
// (https://api.qdrant.tech). Later chapters move to Postgres + pgvector.
import './env.ts';
import { createHash } from 'node:crypto';

export const QDRANT_URL = process.env.QDRANT_URL ?? 'http://localhost:6333';
export const COLLECTION = process.env.QDRANT_COLLECTION ?? 'simform'; // like a table: Simform's chunks

/** What Qdrant keeps next to each vector. */
export type Payload = { path: string; title: string; heading: string; page: number | null; content: string; hash: string; n: number };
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

export const exists = async () => (await call<{ exists: boolean }>('GET', `/collections/${COLLECTION}/exists`)).exists;

/** Create the collection once: vectors of `size` numbers, compared by cosine. Returns false if it was already there. */
export async function createCollection(size: number) {
  if (await exists()) return false;
  await call('PUT', `/collections/${COLLECTION}`, { vectors: { size, distance: 'Cosine' } });
  await call('PUT', `/collections/${COLLECTION}/index?wait=true`, { field_name: 'path', field_schema: 'keyword' }); // quick per-file lookups
  return true;
}

/** How many chunks are stored (0 if there is no collection yet). */
export const count = async (filter?: object) => ((await exists()) ? (await call<{ count: number }>('POST', `/collections/${COLLECTION}/points/count`, { exact: true, filter })).count : 0);

const fileFilter = (path: string, hash?: string) => ({ must: [{ key: 'path', match: { value: path } }, ...(hash ? [{ key: 'hash', match: { value: hash } }] : [])] });
/** Is this exact version of the file stored already? */
export const hasFile = async (path: string, hash: string) => (await count(fileFilter(path, hash))) > 0;
/** Remove every chunk of one file (before saving a new version of it). */
export const deleteFile = (path: string) => call('POST', `/collections/${COLLECTION}/points/delete?wait=true`, { filter: fileFilter(path) });
export const upsert = (points: Point[]) => call('PUT', `/collections/${COLLECTION}/points?wait=true`, { points });

/** The search request: “the k points nearest to this vector, with their text”. */
export const searchRequest = (vector: number[], k: number) => ({ query: vector, limit: k, with_payload: true });
export async function nearest(vector: number[], k = 5) {
  return (await call<{ points: { id: string; score: number; payload: Payload }[] }>('POST', `/collections/${COLLECTION}/points/query`, searchRequest(vector, k))).points;
}
