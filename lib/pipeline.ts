// Staged ingestion (chapter 6): an assembly line with one queue per kind of work.
//
//   file → [parse queue: CPU] → [embed queue: model server] → Postgres
//
// Every file has a row in ingest_files saying where it is. Every job is safe to run twice.
import { createHash } from 'node:crypto';
import { relative } from 'node:path';
import { embed } from './ai.ts';
import { chunk, toEmbed, type Chunk } from './chunk.ts';
import { createTables, sql } from './db.ts';
import { addContext, fileHash, saveDocument } from './ingest.ts';
import { parseFile } from './parse.ts';
import { makeQueue, makeWorker } from './queue.ts';

export type ParseJob = { path: string; rel: string; hash: string; ocr: boolean };
export type EmbedJob = { rel: string; hash: string; title: string; chunks: Chunk[] };
export const STAGES = ['queued', 'parsing', 'embedding', 'done', 'empty', 'failed'] as const;

export const parseQueue = makeQueue<ParseJob>('parse');
export const embedQueue = makeQueue<EmbedJob>('embed');
const RETRY = { attempts: 3, backoff: { type: 'exponential', delay: 1000 }, removeOnComplete: { count: 5000 }, removeOnFail: { count: 5000 } };

/** One row per file: where it is in the line, and what went wrong if it failed. */
export async function createStatusTable() {
  await createTables();
  await sql`create table if not exists ingest_files (
    path text primary key,           -- e.g. simform/archive/kb/e-4174.md
    hash text not null,              -- the file's fingerprint when it was queued
    stage text not null,             -- queued, parsing, embedding, done, empty, failed
    error text                       -- why it failed
  )`;
}

const setStage = (rel: string, stage: string, error: string | null = null) =>
  sql`update ingest_files set stage = ${stage}, error = ${error} where path = ${rel}`;

/** The job id is a hash of path + content: the same file twice is one job; a changed file is a new job. */
const jobId = (rel: string, hash: string) => createHash('sha1').update(`${rel}\n${hash}`).digest('hex');

/** Queue files for ingestion. Unchanged files that are already in the database are skipped. */
export async function enqueueFiles(paths: string[], root: string, opts: { ocr?: boolean; force?: boolean } = {}) {
  await createStatusTable();
  const saved = new Map((await sql`select path, hash from documents`).map((r: { path: string; hash: string }) => [r.path, r.hash]));
  let queued = 0, skipped = 0;
  const jobs = [];
  for (const path of paths) {
    const rel = relative(root, path), hash = await fileHash(path);
    if (saved.get(rel) === hash && !opts.force) { skipped++; continue; }
    await sql`insert into ingest_files (path, hash, stage) values (${rel}, ${hash}, 'queued')
              on conflict (path) do update set hash = excluded.hash, stage = 'queued', error = null`;
    jobs.push({ name: 'parse', data: { path, rel, hash, ocr: opts.ocr ?? false }, opts: { ...RETRY, jobId: opts.force ? undefined : jobId(rel, hash) } });
    queued++;
  }
  for (let i = 0; i < jobs.length; i += 500) await parseQueue.addBulk(jobs.slice(i, i + 500));
  return { queued, skipped };
}

/** Start both kinds of worker. Parsing uses the CPU, so it can run many at once; embedding is limited by the model server. */
export function startWorkers(opts: { parse?: number; embed?: number; log?: (line: string) => void } = {}) {
  const lock = { lockDuration: 15_000, stalledInterval: 5_000 }; // a crashed worker's jobs are picked up again within ~15 s
  const parser = makeWorker<ParseJob>('parse', async job => {
    const { path, rel, hash, ocr } = job.data;
    await setStage(rel, 'parsing');
    const doc = await parseFile(path, { ocr });
    const chunks = await addContext(doc, chunk(doc));
    if (!chunks.length) { await setStage(rel, 'empty', doc.warning ?? 'no text'); return; }
    // Same parse job → same embed job id, so a retried parse never queues the embedding twice.
    await embedQueue.add('embed', { rel, hash, title: doc.title, chunks }, { ...RETRY, jobId: `embed-${job.id}` });
    await setStage(rel, 'embedding');
  }, { concurrency: opts.parse ?? 4, ...lock });

  const embedder = makeWorker<EmbedJob>('embed', async job => {
    const { rel, hash, title, chunks } = job.data;
    const vectors = await embed(chunks.map(toEmbed));
    await saveDocument(rel, hash, { path: rel, title, blocks: [] }, chunks, vectors); // replaces any older copy: safe to run twice
    await setStage(rel, 'done');
    opts.log?.(`done   ${rel} (${chunks.length} chunks)`);
  }, { concurrency: opts.embed ?? 2, ...lock });

  for (const w of [parser, embedder]) w.on('failed', async (job, err) => {
    if (!job) return;
    const final = job.attemptsMade >= (job.opts.attempts ?? 1);
    if (final) await setStage(job.data.rel, 'failed', err.message);
    opts.log?.(`${final ? 'FAILED' : 'retry '} ${job.data.rel}: ${err.message}`);
  });
  return { parser, embedder, close: () => Promise.all([parser.close(), embedder.close()]) };
}

/** How many files are at each stage. */
export async function stageCounts(prefix: string | string[] = '') {
  const where = Array.isArray(prefix) ? sql`path = any(${prefix})` : sql`path like ${prefix + '%'}`;
  const rows = await sql`select stage, count(*)::int as n from ingest_files where ${where} group by stage`;
  return Object.fromEntries(STAGES.map(s => [s, rows.find((r: { stage: string }) => r.stage === s)?.n ?? 0])) as Record<(typeof STAGES)[number], number>;
}

/** Are workers running somewhere (another terminal, `node app/worker.ts`)? */
export const workersRunning = async () => (await parseQueue.getWorkersCount()) > 0 && (await embedQueue.getWorkersCount()) > 0;
