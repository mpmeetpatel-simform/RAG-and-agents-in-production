// Basic RAG (chapter 3), start to finish, with Qdrant as the store.
//   Once per file:   ① read → ② cut into chunks → ③ embed → store in Qdrant
//   Every question:  embed it → ④ find the nearest chunks → ⑤ prompt with numbered sources → answer
import { join, relative } from 'node:path';
import { embed, embedQuery } from './ai.ts';
import { chunk, toEmbed } from './chunk.ts';
import { DOCS, fileHash, listFiles } from './ingest.ts';
import { parseFile } from './parse.ts';
import * as qdrant from './qdrant.ts';

export const SIMFORM_DOCS = join(DOCS, 'simform');
export const K = 5; // chunks the model reads

export type Hit = { id: number; path: string; title: string; heading: string; page: number | null; content: string; score: number };
export type Indexed = { path: string; status: 'added' | 'skipped' | 'empty'; chunks: number; ms: number; warning?: string };

/** Read, cut, embed and store one file. An unchanged file (same fingerprint) is skipped.
 *  `root` is the folder paths are stored relative to (data/docs; chapter 4's uploads live in data/large). */
export async function indexFile(file: string, opts: { ocr?: boolean; root?: string } = {}): Promise<Indexed> {
  const started = performance.now(), path = relative(opts.root ?? DOCS, file), hash = await fileHash(file);
  const ms = () => performance.now() - started;
  if ((await qdrant.exists()) && (await qdrant.hasFile(path, hash))) return { path, status: 'skipped', chunks: 0, ms: ms() };
  const doc = await parseFile(file, opts);                   // ① read: text + headings
  const chunks = chunk(doc);                                  // ② cut: one chunk per section
  if (!chunks.length) return { path, status: 'empty', chunks: 0, ms: ms(), warning: doc.warning };
  const vectors = await embed(chunks.map(toEmbed));           // ③ embed: one vector per chunk
  await qdrant.createCollection(vectors[0]!.length);
  await qdrant.deleteFile(path);                              // drop an older version of this file
  await qdrant.upsert(chunks.map((c, n) => ({
    id: qdrant.pointId(path, n), vector: vectors[n]!,
    payload: { path, title: doc.title, heading: c.heading, page: c.page ?? null, content: c.text, hash, n },
  })));
  return { path, status: 'added', chunks: chunks.length, ms: ms(), warning: doc.warning };
}

/** Index every one of Simform's files. Scanned PDFs need OCR (Docling); without it they come out empty. */
export async function indexAll(opts: { ocr?: boolean; onFile?: (r: Indexed) => void } = {}) {
  const results: Indexed[] = [];
  for (const file of await listFiles(SIMFORM_DOCS)) { const r = await indexFile(file, opts); results.push(r); opts.onFile?.(r); }
  return results;
}

/** ④ The K chunks nearest to the question. Pass `vector` if the question is embedded already, `store` for another chapter's collection. */
export async function retrieve(question: string, k = K, vector?: number[], store: qdrant.Store = qdrant.ch3): Promise<Hit[]> {
  const v = vector ?? (await embedQuery(question));
  return (await store.nearest(v, k)).map((p, i) => ({ id: i + 1, path: p.payload.path, title: p.payload.title, heading: p.payload.heading, page: p.payload.page, content: p.payload.content, score: p.score }));
}

export const doclingUp = () => fetch(`${process.env.DOCLING_URL ?? 'http://localhost:5001'}/health`, { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false);
