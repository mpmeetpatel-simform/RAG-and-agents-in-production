// Job queues (chapter 4): every file, every change, in the background.
//
//   upload / edit / copy / delete → [ “index” queue, kept in Redis by BullMQ ] → workers: syncFile(name)
//
// An upload stores the file in chapter 4's folder, then adds a job. A job doesn't carry the file: it names it, and the
// worker looks at the file as it is when the job's turn comes. Then one question decides the work, using SimAI's
// file list (name → fingerprint, kept in Redis):
//
//                        bytes never seen          bytes seen before
//   name never seen      new file: embed it        a copy: no embedding, the name joins the same chunks
//   name seen before     new version: embed it,    the same file again: nothing to do
//                        drop the old chunks
//   file gone            drop the name; the chunks go when no name has those bytes any more
//
// Chunks belong to the content (one set per fingerprint), so a copy is stored once.
// A job that throws is tried again (after 1 s, then 2 s); after 3 tries it lands in the failed list with its reason.
//
// Everything here is chapter 4's own (lib/space.ts): Qdrant collection “ch04”, Redis keys “ch04:…”, files in data/large/ch04/.
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, normalize, relative, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Job } from 'bullmq';
import { embed } from './ai.ts';
import { chunk, toEmbed } from './chunk.ts';
import { fileHash } from './ingest.ts';
import { parseFile } from './parse.ts';
import * as qdrant from './qdrant.ts';
import { makeQueue, makeWorker } from './queue.ts';
import { connectRedis } from './redis.ts';
import { CH4 } from './space.ts';

export { CH4 };
export const store = qdrant.collection(CH4.collection);

/** Every file chapter 4's SimAI was given lives here; a file's name is its path inside. */
export const FILES_DIR = join(CH4.dir, 'files');
const fileOf = (name: string) => join(FILES_DIR, name);
/** A name from outside (the browser): a plain relative path, never “..”. */
export function safeName(name: string) {
  const n = normalize(String(name)).replace(/^[/\\]+/, '');
  if (!n || n.split(/[/\\]/).includes('..')) throw new Error(`Not a file name: ${name}`);
  return n.split(sep).join('/');
}

export type FileJob = { path: string; ocr: boolean };
export const QUEUE = 'index';
export const indexQueue = makeQueue<FileJob>(QUEUE, CH4.id);           // Redis keys ch04:index:…

/** Try a failing job 3 times, waiting 1 s, then 2 s. Keep finished jobs for an hour, so progress can be read back. */
export const JOB_OPTS = {
  attempts: 3, backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: { age: 3600 }, removeOnFail: { age: 24 * 3600 },
} as const;

// ------------------------------------------------------------------ the jobs

/** One job: “look at this file”. While a job for the same name and version still waits or runs, the same one again is ignored. */
const job = (path: string, name: 'upload' | 'delete', version: string, ocr = false) =>
  ({ name, data: { path, ocr }, opts: { ...JOB_OPTS, deduplication: { id: `${path}@${version}` } } });

async function addJobs(names: string[], ocr = false) {
  const jobs = await Promise.all(names.map(async n => job(n, 'upload', (await fileHash(fileOf(n))).slice(0, 10), ocr)));
  for (let i = 0; i < jobs.length; i += 500) await indexQueue.addBulk(jobs.slice(i, i + 500));
  return names;
}

/** The upload: store each file (named by its path under `base`, inside folder `into`), then one job per file. Moments, whatever the work costs later. */
export async function uploadFiles(files: string[], base: string, opts: { into?: string; ocr?: boolean } = {}) {
  const names = files.map(f => safeName(join(opts.into ?? '', relative(base, f))));
  for (let i = 0; i < files.length; i += 200) // copy in batches, so 3,000 files don't open 3,000 handles at once
    await Promise.all(files.slice(i, i + 200).map(async (f, j) => { const to = fileOf(names[i + j]!); await mkdir(dirname(to), { recursive: true }); await copyFile(f, to); }));
  return addJobs(names, opts.ocr);
}

/** Files sent from a browser: stored under uploads/, then queued. */
export async function uploadBytes(files: { name: string; bytes: Uint8Array }[], ocr = false) {
  const seen = new Set<string>(); // two files with the same name in one upload: the second gets “ (1)”
  const names = files.map(f => {
    const b = basename(f.name), ext = extname(b), stem = b.slice(0, b.length - ext.length);
    let n = 0, name = b;
    while (seen.has(name)) name = `${stem} (${++n})${ext}`;
    seen.add(name);
    return safeName(`uploads/${name}`);
  });
  await mkdir(fileOf('uploads'), { recursive: true });
  await Promise.all(files.map((f, i) => writeFile(fileOf(names[i]!), f.bytes)));
  return addJobs(names, ocr);
}

/** Queue files that are already stored (“upload again”). */
export const queueAgain = (names: string[], ocr = false) => addJobs(names.map(safeName), ocr);

/** Change a text file: a new version, queued. */
export async function editFile(name: string, text: string) { await writeFile(fileOf(safeName(name)), text); return addJobs([safeName(name)]); }

/** Save a copy under the next free name, “… (1).md”, and queue it. Returns the new name. */
export async function duplicateFile(name: string) {
  const from = safeName(name), ext = extname(from), stem = from.slice(0, -ext.length || undefined).replace(/ \(\d+\)$/, '');
  let n = 1, to = '';
  do to = `${stem} (${n++})${ext}`; while (existsSync(fileOf(to)));
  await copyFile(fileOf(from), fileOf(to));
  await addJobs([to]);
  return to;
}

/** Delete a file, and queue a job so its chunks leave too. */
export async function deleteFile(name: string) {
  const path = safeName(name);
  await rm(fileOf(path), { force: true });
  const j = job(path, 'delete', 'gone');
  await indexQueue.add(j.name, j.data, j.opts);
}

/** A text file's content, for editing. */
export async function readText(name: string) {
  const path = safeName(name);
  if (!/\.(md|txt|html|csv)$/i.test(path)) throw new Error('Only .md, .txt, .html and .csv files can be edited here.');
  return readFile(fileOf(path), 'utf8');
}

// ------------------------------------------------------------------ SimAI's file list, in Redis

const redis = connectRedis();
const FILES = CH4.key('files');                          // hash: file name → fingerprint
const NAMES = (hash: string) => CH4.key(`names:${hash}`); // set: the file names with these bytes
const LAST = CH4.key('last');                            // hash: file name → what the worker last did with it
const CLAIM = (hash: string) => CH4.key(`embedding:${hash}`); // “a worker is embedding these bytes right now”

/** Every file SimAI holds, with its fingerprint. */
export const fileList = async () => new Map(Object.entries(await redis.hgetall(FILES)));

export type Case = 'new' | 'version' | 'copy' | 'same' | 'deleted' | 'empty';
export type Synced = { path: string; case: Case; embedded: number; ms: number; copyOf?: string; dropped?: boolean; warning?: string };

/** The worker's whole job: make SimAI hold this file as it is now (or not at all, if it's gone). Safe to run twice. */
export async function syncFile({ path, ocr }: FileJob): Promise<Synced> {
  const t = performance.now(), file = fileOf(path);
  const hash = existsSync(file) ? await fileHash(file) : null;  // null: the file is gone
  let before = await redis.hget(FILES, path);                    // what SimAI holds for this name
  let result: Synced = { path, case: hash ? 'same' : 'deleted', embedded: 0, ms: 0 };
  if (hash === before) return { ...result, ms: Math.round(performance.now() - t) }; // nothing changed: nothing to do

  let copyOf: string | undefined, claimed = false;
  // Two workers can get the same bytes at once (a file and its copy, side by side in the queue). Only one may embed them:
  // the first to claim the fingerprint. The other waits for it, and then its file is a copy.
  while (hash) {
    copyOf = (await redis.smembers(NAMES(hash))).find(n => n !== path);
    if (copyOf || (await redis.set(CLAIM(hash), path, 'EX', 120, 'NX'))) { claimed = !copyOf; break; }
    await sleep(200);
    before = await redis.hget(FILES, path);
    if (before === hash) return { ...result, ms: Math.round(performance.now() - t) }; // another job did this very file
  }

  if (!hash) await redis.hdel(FILES, path);
  else try {
    if (copyOf) result = { path, case: 'copy', embedded: 0, ms: 0, copyOf };  // bytes seen before: no embedding
    else {
      const doc = await parseFile(file, { ocr });                // chapter 3's four steps: read,
      const chunks = chunk(doc);                                 // cut,
      if (chunks.length) {
        const vectors = await embed(chunks.map(toEmbed));        // embed,
        await store.createCollection(vectors[0]!.length);
        await store.upsert(chunks.map((c, n) => ({              // store: one set of chunks per content
          id: qdrant.pointId(hash, n), vector: vectors[n]!,
          payload: { path, title: doc.title, heading: c.heading, page: c.page ?? null, content: c.text, hash, n },
        })));
      }
      result = { path, case: !chunks.length ? 'empty' : before ? 'version' : 'new', embedded: chunks.length, ms: 0, warning: doc.warning };
    }
    await redis.multi().hset(FILES, path, hash).sadd(NAMES(hash), path).exec();
  } finally {
    if (claimed) await redis.del(CLAIM(hash));
  }

  if (before) result.dropped = await dropName(path, before);   // the old bytes lose this name
  return { ...result, ms: Math.round(performance.now() - t) };
}

/** `path` no longer has bytes `hash`. Returns true if that removed the chunks (no other name had them). */
async function dropName(path: string, hash: string) {
  await redis.srem(NAMES(hash), path);
  const [other] = await redis.smembers(NAMES(hash));
  if (!other) { await store.deleteContent(hash); return true; }
  await store.renameContent(hash, path, other); // chunks that cited this name now cite a copy that's still there
  return false;
}

// ------------------------------------------------------------------ workers and progress

/** Workers: `concurrency` jobs at once in this program. Start more programs (`pnpm worker`) for more. */
export function startIndexWorkers(opts: { concurrency?: number; onDone?: (r: Synced) => void; onFail?: (job: Job<FileJob>, err: Error, final: boolean) => void } = {}) {
  const worker = makeWorker<FileJob, Synced>(QUEUE, async job => {
    try {
      const r = await syncFile(job.data);
      await redis.hset(LAST, job.data.path, JSON.stringify({ ...r, at: Date.now() }));
      return r;
    } catch (e) {
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) // its last try: remember why
        await redis.hset(LAST, job.data.path, JSON.stringify({ path: job.data.path, case: 'failed', reason: (e as Error).message, tries: job.attemptsMade + 1, at: Date.now() }));
      throw e;
    }
  }, { prefix: CH4.id, concurrency: opts.concurrency ?? 2 });
  worker.on('completed', (_, r) => opts.onDone?.(r));
  worker.on('failed', (job, err) => job && opts.onFail?.(job, err, job.attemptsMade >= (job.opts.attempts ?? 1)));
  worker.on('error', () => {}); // a lost Redis connection: BullMQ reconnects by itself
  return worker;
}

/** Noor's progress bar: how many jobs are in each state. */
export const progress = () => indexQueue.getJobCounts('waiting', 'active', 'delayed', 'completed', 'failed');

/** The failed list: which files, and why. */
export const failedFiles = async () =>
  (await indexQueue.getFailed()).map(j => ({ path: j.data.path, reason: j.failedReason, tries: j.attemptsMade }));

/** What finished jobs returned since `since` (ms): a step's way to see what happened, whichever worker did it. */
export async function finishedSince(since: number) {
  const jobs = await indexQueue.getJobs(['completed'], 0, -1);
  return jobs.filter(j => (j.finishedOn ?? 0) >= since).sort((a, b) => a.finishedOn! - b.finishedOn!).map(j => j.returnvalue as Synced);
}

// ------------------------------------------------------------------ the Playground's view

export type Last = Partial<Synced> & { case: Case | 'failed'; reason?: string; tries?: number; at: number };
export type FileRow = { name: string; stored: boolean; hash?: string; job?: 'waiting' | 'running' | 'retrying'; deleting?: boolean; last?: Last };

async function walk(dir: string, base = dir): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...await walk(join(dir, e.name), base));
    else out.push(relative(base, join(dir, e.name)).split(sep).join('/'));
  }
  return out;
}

/** Everything the Playground shows: the queue's counts, and every file with its job and what was last done with it. */
export async function snapshot() {
  const [counts, paused, workers, names, list, last, waiting, active, delayed, chunks] = await Promise.all([
    progress(), indexQueue.isPaused(), indexQueue.getWorkersCount(), walk(FILES_DIR), redis.hgetall(FILES), redis.hgetall(LAST),
    indexQueue.getWaiting(0, -1), indexQueue.getActive(0, -1), indexQueue.getDelayed(0, -1), store.count().catch(() => null),
  ]);
  const jobs = new Map<string, { state: FileRow['job']; deleting: boolean }>();
  for (const [state, js] of [['waiting', waiting], ['retrying', delayed], ['running', active]] as const)
    for (const j of js) if (j?.data) jobs.set(j.data.path, { state, deleting: j.name === 'delete' });
  const all = [...new Set([...names, ...Object.keys(last), ...jobs.keys()])].sort();
  const stored = new Set(names);
  const files: FileRow[] = all.map(name => ({
    name, stored: stored.has(name), hash: list[name]?.slice(0, 6),
    job: jobs.get(name)?.state, deleting: jobs.get(name)?.deleting, last: last[name] ? JSON.parse(last[name]!) : undefined,
  }));
  return { counts, paused, workers, chunks, names: Object.keys(list).length, files };
}

/** Pause or resume every worker (the queue itself is paused, in Redis). */
export const setPaused = (paused: boolean) => (paused ? indexQueue.pause() : indexQueue.resume());

/** Start chapter 4 again: no jobs, no chunks, no file list, no files. Touches nothing of another chapter. */
export async function resetChapter() {
  await indexQueue.obliterate({ force: true });
  await store.drop();
  const keys = await redis.keys(`${CH4.id}:*`);
  for (let i = 0; i < keys.length; i += 500) await redis.del(...keys.slice(i, i + 500));
  await rm(FILES_DIR, { recursive: true, force: true });
}

/** Close the connections, so a step can end. */
export const closeBackground = () => Promise.all([indexQueue.close(), redis.quit()]);
