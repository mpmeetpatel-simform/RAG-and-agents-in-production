// File → parse → chunk → embed → save. Built in chapter 5; workers (chapter 6) call the same steps.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { embed } from './ai.ts';
import { chunk as chunkDoc, header, toEmbed, type Chunk } from './chunk.ts';
import { hasColumn, sql, toVector } from './db.ts';
import { parseFile, SUPPORTED, type Parsed } from './parse.ts';

export const DOCS = join(import.meta.dirname, '..', 'data', 'docs');

/** Every supported file under a folder. */
export async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries.filter(e => e.isFile() && SUPPORTED.includes(extname(e.name))).map(e => join(e.parentPath, e.name)).sort();
}

/** A fingerprint of the file's bytes. Same bytes = same hash, so unchanged files can be skipped. */
export const fileHash = async (path: string) => createHash('sha256').update(await readFile(path)).digest('hex');

let permissions: Record<string, string[]> | undefined;
const groupsFor = async (rel: string) => {
  permissions ??= await readFile(join(DOCS, 'permissions.json'), 'utf8').then(JSON.parse).catch(() => ({}));
  return permissions![rel] ?? [];
};

/** Chapter 10: once chunks have a context column, every chunk carries its title and section into the embedding. */
export async function addContext(doc: Parsed, chunks: Chunk[]) {
  if (!(await hasColumn('chunks', 'context'))) return chunks;
  return chunks.map(c => ({ ...c, context: c.context ?? header(doc.title, c.heading) }));
}

export type IngestResult = { path: string; status: 'added' | 'updated' | 'skipped' | 'empty'; chunks: number; embedded?: number; ms: number; warning?: string };

/**
 * Save one parsed + chunked + embedded document, in one transaction (safe to run twice).
 * Normally it replaces the old copy. With `newVersion` (chapter 6) the old copy is kept and marked superseded.
 */
export async function saveDocument(rel: string, hash: string, doc: Parsed, chunks: Chunk[], vectors: number[][], opts: { newVersion?: boolean } = {}) {
  const tenant = rel.split('/')[0]!;
  const withTenant = await hasColumn('documents', 'tenant');
  const withVersions = await hasColumn('documents', 'version');
  const withContext = await hasColumn('chunks', 'context');
  const groups = await groupsFor(rel);
  // Chapter 9: drop boilerplate (text that appears in many documents, like a page footer). It can't tell documents apart.
  if (await hasColumn('boilerplate', 'content')) {
    const skip = new Set((await sql`select content from boilerplate where content = any(${chunks.map(c => c.text)})`).map((r: { content: string }) => r.content));
    if (skip.size) { const keep = chunks.map((c, i) => [c, vectors[i]!] as const).filter(([c]) => !skip.has(c.text)); chunks = keep.map(k => k[0]); vectors = keep.map(k => k[1]); }
  }
  await sql.begin(async tx => {
    let version = 1;
    if (withVersions && opts.newVersion) {
      [{ version }] = await tx`select coalesce(max(version), 0) + 1 as version from documents where path = ${rel}`;
      await tx`update documents set status = 'superseded' where path = ${rel} and status = 'current'`;
    } else if (withVersions) {
      const [current] = await tx`delete from documents where path = ${rel} and status = 'current' returning version`;
      version = current?.version ?? 1;
    } else await tx`delete from documents where path = ${rel}`;

    const row: Record<string, unknown> = { path: rel, title: doc.title, hash };
    if (withTenant) Object.assign(row, { tenant, groups });
    if (withVersions) Object.assign(row, { version, status: 'current' });
    const [{ id }] = await tx`insert into documents ${tx(row)} returning id`;
    const rows = chunks.map((c, n) => ({
      document_id: id, n, heading: c.heading, page: c.page ?? null, content: c.text, embedding: toVector(vectors[n]!),
      ...(withTenant ? { tenant, groups } : {}),
      ...(withContext ? { context: c.context ?? null } : {}),
    }));
    for (let i = 0; i < rows.length; i += 200) await tx`insert into chunks ${tx(rows.slice(i, i + 200))}`;
  });
}

/** Chapter 6: vectors we already have for this document, by the text they were made from. Unchanged chunks don't need embedding again. */
async function knownVectors(rel: string): Promise<Map<string, number[]>> {
  const current = (await hasColumn('documents', 'version')) ? sql`and d.status = 'current'` : sql``;
  const context = (await hasColumn('chunks', 'context')) ? sql`c.context` : sql`null::text`;
  const rows = await sql`select c.content, ${context} as context, c.embedding::text as v from chunks c join documents d on d.id = c.document_id where d.path = ${rel} ${current}`;
  return new Map(rows.map((r: { content: string; context: string | null; v: string }) => [toEmbed({ text: r.content, heading: '', context: r.context ?? undefined }), JSON.parse(r.v)]));
}

/** Embed only the chunks whose text is new; reuse the rest. */
export async function embedChanged(rel: string, chunks: Chunk[]) {
  const known = await knownVectors(rel);
  const todo = chunks.filter(c => !known.has(toEmbed(c)));
  const fresh = await embed(todo.map(toEmbed));
  todo.forEach((c, i) => known.set(toEmbed(c), fresh[i]!));
  return { vectors: chunks.map(c => known.get(toEmbed(c))!), embedded: todo.length, reused: chunks.length - todo.length };
}

export type IngestOptions = { root?: string; force?: boolean; ocr?: boolean; newVersion?: boolean };

/** Ingest one file. Skips it if the same bytes are already saved. */
export async function ingestFile(path: string, opts: IngestOptions = {}): Promise<IngestResult> {
  const started = performance.now();
  const rel = relative(opts.root ?? DOCS, path);
  const hash = await fileHash(path);
  const current = (await hasColumn('documents', 'version')) ? sql`and status = 'current'` : sql``;
  const [existing] = await sql`select hash from documents where path = ${rel} ${current}`;
  if (existing?.hash === hash && !opts.force) return { path: rel, status: 'skipped', chunks: 0, ms: performance.now() - started };

  const doc = await parseFile(path, { ocr: opts.ocr });
  const chunks = await addContext(doc, chunkDoc(doc));
  if (!chunks.length) return { path: rel, status: 'empty', chunks: 0, ms: performance.now() - started, warning: doc.warning };
  const { vectors, embedded } = await embedChanged(rel, chunks);
  await saveDocument(rel, hash, doc, chunks, vectors, { newVersion: opts.newVersion });
  return { path: rel, status: existing ? 'updated' : 'added', chunks: chunks.length, embedded, ms: performance.now() - started, warning: doc.warning };
}
