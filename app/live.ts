// Setup's “look inside”: what each service holds right now, read live. The page asks again every 2 seconds.
// Every answer has the same shape, so one small component draws them all.
import { allChatAccounts, chatModelDetails, chatModelName, chatUsage } from '../lib/ai.ts';
import { sql } from '../lib/db.ts';
import { connectRedis } from '../lib/redis.ts';
import { MODEL_URLS, type ServiceId } from '../lib/services.ts';
import { QDRANT_URL } from '../lib/qdrant.ts';
import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { DOCS, listFiles } from '../lib/ingest.ts';
import { parseFile } from '../lib/parse.ts';
import { SIMFORM_DOCS } from '../lib/rag.ts';
import { dbSnapshot, sampleRows, type Cell } from './inspect.ts';
import { makeQueue } from '../lib/queue.ts';
import type { Queue } from 'bullmq';

export type LiveTable = { title: string; columns: string[]; rows: Cell[][]; page?: { offset: number; size: number; total: number } }; // page: this table can be paged with ?offset=
export type Live = {
  facts: [string, string][];
  tables: LiveTable[];
  pick?: { label: string; options: string[]; value: string }; // e.g. which table or collection to show
  link?: { label: string; url: string };
  tryText?: string;                                             // this service can be tried with a text box
};

const get = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(3000), headers: { 'content-type': 'application/json' } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} from ${url}`);
  return res.json() as Promise<T>;
};
const short = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const num = (n: number) => n.toLocaleString('en');
const round = (v: number[]) => v.map(x => Math.round(x * 1000) / 1000);
const PAGE = 10;
type Opts = { pick?: string; text?: string; offset?: number };

/** A llama-server: which model file, how much text at once, and (for embedders) a text to turn into numbers. */
async function model(id: 'embedder' | 'nextWord' | 'reranker', text?: string): Promise<Live> {
  const base = MODEL_URLS[id].replace(/\/v1$/, '');
  const props = await get<{ model_path?: string; total_slots?: number; build_info?: string; default_generation_settings?: { n_ctx?: number } }>(`${base}/props`);
  const facts: [string, string][] = [
    ['address', base], ['model file', props.model_path?.split('/').pop() ?? '?'],
    ['reads up to', `${num(props.default_generation_settings?.n_ctx ?? 0)} tokens`], ['at the same time', String(props.total_slots ?? 1)],
    ...(props.build_info ? [['llama.cpp', props.build_info] as [string, string]] : []),
  ];
  const tables: LiveTable[] = [];
  const embeds = id === 'embedder';
  if (embeds && text) {
    const { data } = await get<{ data: { embedding: number[] }[] }>(`${MODEL_URLS[id]}/embeddings`, { method: 'POST', body: JSON.stringify({ input: [text] }) });
    const v = data[0]!.embedding;
    tables.push({ title: `“${short(text, 60)}” → ${num(v.length)} numbers`, columns: ['first 8', 'vector'], rows: [[round(v.slice(0, 8)).join(', '), { vector: round(v) }]] });
  }
  return { facts, tables, tryText: embeds ? 'How many vacation days do I get?' : undefined };
}

/** Qdrant: its collections, the chunks themselves (text, file, and every number of the vector), and chunks per file. */
async function qdrant({ pick, offset = 0 }: Opts): Promise<Live> {
  const { result } = await get<{ result: { collections: { name: string }[] } }>(`${QDRANT_URL}/collections`);
  const names = result.collections.map(c => c.name).sort();
  const facts: [string, string][] = [['address', QDRANT_URL], ['collections', names.join(', ') || 'none yet: index Simform’s files in the Playground']];
  const link = { label: 'Qdrant’s own dashboard', url: `${QDRANT_URL}/dashboard` };
  if (!names.length) return { facts, tables: [], link };
  const name = pick && names.includes(pick) ? pick : names[0]!;
  type Info = { status: string; points_count: number; config: { params: { vectors: { size: number; distance: string } } } };
  const info = (await get<{ result: Info }>(`${QDRANT_URL}/collections/${name}`)).result;
  facts.push(['chunks', num(info.points_count)], ['each vector', `${num(info.config.params.vectors.size)} numbers, compared by ${info.config.params.vectors.distance}`], ['status', info.status]);

  // With no query, Qdrant's query API lists points in id order, and `offset` skips the first ones: a page.
  type P = { id: string; payload: Record<string, unknown>; vector: number[] };
  const points = (await get<{ result: { points: P[] } }>(`${QDRANT_URL}/collections/${name}/points/query`, { method: 'POST', body: JSON.stringify({ limit: PAGE, offset, with_payload: true, with_vector: true }) })).result.points;
  const tables: LiveTable[] = [{
    title: 'chunks', columns: ['id', 'file', 'heading', 'page', 'text', 'vector'], page: { offset, size: PAGE, total: info.points_count },
    rows: points.map(p => [String(p.id).slice(0, 8), String(p.payload.path ?? ''), String(p.payload.heading ?? ''), p.payload.page == null ? null : String(p.payload.page), String(p.payload.content ?? ''), { vector: p.vector }]),
  }];
  const facets = await get<{ result: { hits: { value: string; count: number }[] } }>(`${QDRANT_URL}/collections/${name}/facet`, { method: 'POST', body: JSON.stringify({ key: 'path', limit: 100 }) }).catch(() => null);
  if (facets) tables.push({ title: `chunks per file · ${facets.result.hits.length} files`, columns: ['file', 'chunks'], rows: facets.result.hits.map(h => [h.value, String(h.count)]) });
  return { facts, tables, link, pick: names.length > 1 ? { label: 'collection', options: names, value: name } : undefined };
}

/** Postgres: its tables with row counts, and the rows of one table, vectors included. */
async function postgres({ pick, offset = 0 }: Opts): Promise<Live> {
  const [{ version }] = await sql`select current_setting('server_version') as version`;
  const ext = await sql`select extname, extversion from pg_extension where extname <> 'plpgsql' order by 1`;
  const { tables } = await dbSnapshot();
  const facts: [string, string][] = [['address', 'localhost:5433 · database rag'], ['Postgres', String(version)], ['extensions', ext.map((e: { extname: string; extversion: string }) => `${e.extname} ${e.extversion}`).join(', ') || 'none']];
  const out: LiveTable[] = [{ title: tables.length === 1 ? "1 table" : `${tables.length} tables`, columns: ['table', 'rows', 'columns'], rows: tables.map(t => [t.name, num(t.rows), t.columns.map(c => c.name).join(', ')]) }];
  if (!tables.length) return { facts, tables: out };
  const name = pick && tables.some(t => t.name === pick) ? pick : (tables.find(t => t.rows > 0) ?? tables[0]!).name;
  const sample = await sampleRows(name, 99, { offset, limit: PAGE, full: true });
  out.push({ title: `${name} · newest first`, columns: sample.columns, rows: sample.rows, page: { offset, size: PAGE, total: tables.find(t => t.name === name)!.rows } });
  return { facts, tables: out, pick: { label: 'table', options: tables.map(t => t.name), value: name } };
}

/** Redis: memory, how many keys, and the keys themselves with their type. */
async function redis(): Promise<Live> {
  const r = connectRedis({ lazyConnect: true, connectTimeout: 1500, retryStrategy: () => null, maxRetriesPerRequest: 0 });
  try {
    await r.connect();
    const [info, size] = await Promise.all([r.info(), r.dbsize()]);
    const field = (k: string) => info.match(new RegExp(`^${k}:(.+)$`, 'm'))?.[1]?.trim() ?? '?';
    const [, keys] = await r.scan('0', 'COUNT', 200);
    const shown = keys.sort().slice(0, 50);
    const types = await Promise.all(shown.map(k => r.type(k)));
    const ttls = await Promise.all(shown.map(k => r.ttl(k)));
    return {
      facts: [['address', 'localhost:6379'], ['Redis', field('redis_version')], ['keys', num(size)], ['memory', field('used_memory_human')]],
      tables: [{ title: size > shown.length ? `the first ${shown.length} of ${num(size)} keys` : 'keys', columns: ['key', 'type', 'expires in'], rows: shown.map((k, i) => [k, types[i]!, ttls[i]! < 0 ? 'never' : `${ttls[i]} s`]) }],
    };
  } finally { r.disconnect(); }
}

async function docling(): Promise<Live> {
  const url = process.env.DOCLING_URL ?? 'http://localhost:5001';
  const v = await get<Record<string, unknown>>(`${url}/version`).catch(() => ({}));
  return { facts: [['address', url], ...Object.entries(v).slice(0, 6).map(([k, x]) => [k, typeof x === 'string' ? x : JSON.stringify(x)] as [string, string])], tables: [], link: { label: 'Docling’s API page', url: `${url}/docs` } };
}

/** ChatGPT: the signed-in accounts, how much of each one's limit is used, and the models it offers. */
async function chat(): Promise<Live> {
  const [accounts, usage, models, chosen] = await Promise.all([allChatAccounts(), chatUsage().catch(() => []), chatModelDetails().catch(() => []), chatModelName().catch(() => '')]);
  const tables: LiveTable[] = [
    { title: 'usage', columns: ['account', 'limit', 'used', 'resets'], rows: usage.flatMap(a => a.meters.filter(m => m.unit === 'percent').map(m => [a.account, m.label, `${m.percentUsed ?? 0}%`, m.resetAt ? new Date(m.resetAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–'])) },
  ];
  tables.push({ title: 'models', columns: ['account', 'model', 'reads up to', 'effort'], rows: models.flatMap(a => a.models.map(m => [a.account, m.id, m.contextWindow ? `${num(m.contextWindow)} tokens` : '–', m.efforts.join(', ') || '–'])) });
  return { facts: [['accounts', accounts.map(a => `${a.name}${a.signedIn ? '' : ' (signed out)'}`).join(', ') || 'none'], ...(chosen ? [['answers with', chosen] as [string, string]] : [])], tables: tables.filter(t => t.rows.length) };
}

/** BullMQ: the job queues (stored in Redis), under each chapter's prefix: chapter 4's “index” is ch04:index. Any other queue in Redis shows up too. */
const queues = new Map<string, Queue>();
async function bullmq(): Promise<Live> {
  const r = connectRedis({ lazyConnect: true, connectTimeout: 1500, retryStrategy: () => null, maxRetriesPerRequest: 0 });
  let names: string[];
  // A queue's keys are <prefix>:<name>:…, and every queue has a <prefix>:<name>:meta key.
  try { await r.connect(); names = (await r.keys('*:*:meta')).map(k => k.slice(0, -5)).filter(k => k.split(':').length === 2); } finally { r.disconnect(); }
  names = [...new Set(names)].sort();
  const rows: Cell[][] = [], jobs: Cell[][] = [];
  for (const name of names) {
    if (!queues.has(name)) { const [prefix, queue] = name.split(':') as [string, string]; queues.set(name, makeQueue(queue, prefix)); }
    const q = queues.get(name)!;
    const [c, workers] = await Promise.all([q.getJobCounts('waiting', 'prioritized', 'active', 'delayed', 'completed', 'failed'), q.getWorkersCount()]);
    rows.push([name, num(c.waiting! + c.prioritized!), num(c.active!), num(c.delayed!), num(c.completed!), num(c.failed!), String(workers)]);
    for (const j of await q.getJobs(['active', 'waiting', 'delayed', 'failed', 'completed'], 0, 4))
      jobs.push([name, String(j.id ?? '').slice(0, 10), await j.getState(), String(j.attemptsMade), j.timestamp ? new Date(j.timestamp).toLocaleTimeString('en-GB') : '–', j.failedReason ?? null, JSON.stringify(j.data)]);
  }
  return {
    facts: [['stored in', 'Redis, localhost:6379 (keys <chapter>:<queue>:…, like ch04:index:wait)'], ['code', 'lib/queue.ts, lib/background.ts'], ['queues', names.join(', ') || 'none yet']],
    tables: [
      { title: 'queues', columns: ['queue', 'waiting', 'running', 'retrying', 'done', 'failed', 'workers'], rows },
      { title: 'recent jobs', columns: ['queue', 'id', 'state', 'attempts', 'added', 'error', 'data'], rows: jobs },
    ],
  };
}

/** The file readers, built into the app: which library reads which type, and what one of Simform's files becomes. */
async function readers({ pick }: Opts): Promise<Live> {
  const version = async (lib: string) => JSON.parse(await readFile(join(import.meta.dirname, '../node_modules', lib, 'package.json'), 'utf8')).version as string;
  const libs: [string, string][] = [['.pdf', 'unpdf'], ['.docx', 'mammoth'], ['.html', 'htmlparser2'], ['.xlsx .csv', 'xlsx'], ['.md .txt', 'none: plain text']];
  const files = (await listFiles(SIMFORM_DOCS)).map(f => relative(DOCS, f)).sort();
  const file = pick && files.includes(pick) ? pick : 'simform/employee-handbook-2026.pdf';
  const doc = await parseFile(join(DOCS, file));
  return {
    facts: await Promise.all(libs.map(async ([ext, lib]) => [ext, lib.startsWith('none') ? lib : `${lib} ${await version(lib)}`] as [string, string])),
    tables: [{ title: `${file} → ${doc.blocks.length} blocks${doc.warning ? ` · ${doc.warning}` : ''}`, columns: ['heading', 'page', 'text'], rows: doc.blocks.map(b => [b.heading.join(' › '), b.page ? String(b.page) : null, b.text]) }],
    pick: { label: 'file', options: files, value: file },
  };
}

/** This app's own API: what the course pages and the playground call. */
const ENDPOINTS: [string, string, string][] = [
  ['POST', '/api/chat', 'basic RAG: embed the question, search Qdrant, prompt, stream the answer'],
  ['GET', '/api/index', 'how many chunks Qdrant holds'],
  ['POST', '/api/index', 'read, cut, embed and store all of Simform’s files'],
  ['GET', '/api/services', 'every service, and whether it runs'],
  ['POST', '/api/services/:id', 'start or stop one'],
  ['GET', '/api/live/:id', 'what one service holds right now (this view)'],
  ['GET', '/api/chatgpt', 'signed-in ChatGPT accounts'],
  ['POST', '/api/chatgpt/signin', 'sign in one more account'],
  ['GET', '/api/models/details', 'the ChatGPT models and their limits'],
  ['GET', '/api/usage', 'how much of each account’s limit is used'],
  ['GET', '/api/course', 'the chapters'],
  ['GET', '/api/modules/:folder', 'one chapter: its lesson and code'],
];
const api = async (): Promise<Live> => ({ facts: [['address', `http://localhost:${process.env.PORT ?? 4000}`], ['code', 'app/server.ts']], tables: [{ title: `${ENDPOINTS.length} endpoints`, columns: ['method', 'path', 'what it does'], rows: ENDPOINTS }] });

export const BUILT_IN = {
  readers: { name: 'File readers', what: 'unpdf · mammoth · htmlparser2 · xlsx', group: 'Parsing', needs: undefined },
  api: { name: 'RAG Lab API', what: 'this app’s own endpoints', group: 'API', needs: undefined },
  bullmq: { name: 'BullMQ', what: 'job queues · waiting, running, done, failed', group: 'Job queue', needs: 'redis' },
} as const satisfies Record<string, { name: string; what: string; group: string; needs?: ServiceId }>;
export type LiveId = ServiceId | keyof typeof BUILT_IN;

export async function live(id: LiveId, opts: Opts = {}): Promise<Live> {
  switch (id) {
    case 'embedder': case 'nextWord': case 'reranker': return model(id, opts.text);
    case 'qdrant': return qdrant(opts);
    case 'postgres': return postgres(opts);
    case 'redis': return redis();
    case 'docling': return docling();
    case 'chat': return chat();
    case 'readers': return readers(opts);
    case 'api': return api();
    case 'bullmq': return bullmq();
    case 'search': return { facts: [['Key', process.env.TINYFISH_API_KEY?.trim() ? 'saved in .env' : 'none']], tables: [] };
  }
}
