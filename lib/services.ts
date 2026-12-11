// Everything the course runs on, and how to start and stop it. The app's Setup page uses this.
//   Models     → llama-server (llama.cpp) runs the GGUF files LM Studio downloaded
//   Containers → Podman runs Qdrant, Docling, and later Postgres and Redis (see compose.yaml)
//   ChatGPT    → signed in through aisubs (lib/ai.ts)
import './env.ts';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chatAccounts } from './ai.ts';
import { sql } from './db.ts';
import { connectRedis } from './redis.ts';

const env = process.env;
const ROOT = join(import.meta.dirname, '..');
/** Is this program installed (somewhere on the PATH)? */
const installed = (cmd: string) => (env.PATH ?? '').split(delimiter).some(dir => dir && existsSync(join(dir, cmd)));
const MODELS_DIR = (env.MODELS_DIR ?? '~/.lmstudio/models').replace(/^~/, homedir());
const EMBED_URL = env.EMBED_URL ?? 'http://localhost:8082/v1';
const EMBED_URL_SMALL = env.EMBED_URL_SMALL ?? 'http://localhost:8083/v1';
const RERANK_URL = env.RERANK_URL ?? 'http://localhost:8081';
export const NEXT_URL = env.NEXT_URL ?? 'http://localhost:8084';
const QDRANT_URL = env.QDRANT_URL ?? 'http://localhost:6333';

// The local models. `file` is where LM Studio saves them (change MODELS_DIR in .env if yours are elsewhere).
const MODELS = {
  embedder: {
    file: 'Qwen/Qwen3-Embedding-4B-GGUF/Qwen3-Embedding-4B-Q4_K_M.gguf', url: EMBED_URL,
    flags: ['--embeddings', '--pooling', 'last', '-c', '8192', '-ub', '8192'], // embeddings only; texts up to 8,192 tokens
  },
  embedderSmall: {
    file: 'Qwen/Qwen3-Embedding-0.6B-GGUF/Qwen3-Embedding-0.6B-Q8_0.gguf', url: EMBED_URL_SMALL,
    flags: ['--embeddings', '--pooling', 'last', '-c', '8192', '-ub', '8192'],
  },
  nextWord: {
    file: 'Qwen/Qwen3-0.6B-GGUF/Qwen3-0.6B-Q8_0.gguf', url: NEXT_URL,
    flags: ['-c', '4096'], // a small chat model, only for chapter 2: shows how it picks the next word
  },
  reranker: {
    file: 'DevQuasar/Qwen.Qwen3-Reranker-0.6B-GGUF/Qwen.Qwen3-Reranker-0.6B.Q8_0.gguf', url: RERANK_URL,
    flags: ['-c', '16384', '-np', '8'], // 8 chunks scored at the same time
  },
};
type ModelId = keyof typeof MODELS;
export const MODEL_URLS = Object.fromEntries(Object.entries(MODELS).map(([id, m]) => [id, m.url])) as Record<ModelId, string>;
const portOf = (url: string) => new URL(url).port;

/** Start llama-server with one model, in the background. What it prints goes to data/.logs/<id>.log. */
async function startModel(id: ModelId) {
  const m = MODELS[id], path = join(MODELS_DIR, m.file);
  if (!existsSync(path)) throw new Error(`Model file not found:\n${path}\nDownload it in LM Studio, or set MODELS_DIR in .env.`);
  if (!installed('llama-server')) throw new Error('llama-server is not installed. Install it with: brew install llama.cpp');
  await freePort(portOf(m.url));
  mkdirSync(join(ROOT, 'data/.logs'), { recursive: true });
  const log = openSync(join(ROOT, `data/.logs/${id}.log`), 'w');
  spawn('llama-server', [...m.flags, '--port', portOf(m.url), '-m', path], { cwd: ROOT, stdio: ['ignore', log, log] }).unref();
}

const stopModel = (id: ModelId) => freePort(portOf(MODELS[id].url));

/** The programs listening on a port (not counting this one). */
async function listeners(port: number | string) {
  const out = await run(['lsof', '-ti', `tcp:${port}`, '-sTCP:LISTEN']).catch(() => '');
  const pids = [...new Set(out.split('\n').filter(Boolean).map(Number))].filter(pid => pid !== process.pid);
  return Promise.all(pids.map(async pid => ({ pid, command: (await run(['ps', '-p', String(pid), '-o', 'command=']).catch(() => '')).trim() })));
}

// Podman's port forwarder: it holds the ports of every container, so stopping it would cut off our database too.
const PODMAN = /gvproxy|podman|vfkit|krunkit/;

/**
 * Make a port free, whatever holds it: an older copy of the app, a stuck model server, anything.
 * Asks it to stop, and forces it after 3 seconds. Podman's forwarder is left alone (see above).
 */
export async function freePort(port: number | string) {
  const found = (await listeners(port)).filter(p => !PODMAN.test(p.command));
  if (!found.length) return;
  for (const p of found) {
    console.log(`Port ${port} was in use by "${p.command.slice(0, 80)}" (pid ${p.pid}): stopping it.`);
    try { process.kill(p.pid, 'SIGTERM'); } catch {}
  }
  const stillThere = async () => (await listeners(port)).filter(l => found.some(f => f.pid === l.pid));
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && (await stillThere()).length) await sleep(100);
  for (const p of await stillThere()) { try { process.kill(p.pid, 'SIGKILL'); } catch {} }
  await sleep(200);
  const left = await stillThere();
  if (left.length) throw new Error(`Port ${port} is held by "${left[0]!.command.slice(0, 80)}" (pid ${left[0]!.pid}), and it couldn't be stopped. Close that program, then try again.`);
}

/** A command, run from the repo folder. Throws with its output if it fails. */
function run([program, ...args]: string[]) {
  return new Promise<string>((resolve, reject) => execFile(program!, args, { cwd: ROOT }, (error, out, err) => {
    if (error) reject(new Error(`${[program, ...args].join(' ')} failed:\n${(err || out || error.message).trim().split('\n').slice(-5).join('\n')}`));
    else resolve(out);
  }));
}

/** Start a container from compose.yaml. On a Mac, Podman runs containers in a small Linux VM: start it first if it's off. */
async function startContainer(name: string, url: string) {
  if (!installed('podman')) throw new Error('Podman is not installed. Install it with: brew install podman podman-compose');
  if (process.platform === 'darwin' || process.platform === 'win32') {
    const state = await run(['podman', 'machine', 'inspect', '--format', '{{.State}}']).catch(() => '');
    if (!state.includes('running')) await run(['podman', 'machine', 'start']);
  }
  await freePort(portOf(url));
  await run(['podman', 'compose', '--profile', 'docling', 'up', '-d', name]);
}
const stopContainer = async (name: string) => { await run(['podman', 'compose', '--profile', 'docling', 'stop', name]); };

const ping = (url: string) => fetch(url, { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false);

type Service = { name: string; what: string; group: string; check: () => Promise<boolean>; up?: () => Promise<void>; down?: () => Promise<void> };

export const SERVICES = {
  embedder: {
    name: 'Embedder', what: 'Qwen3-Embedding-4B · text → numbers', group: 'Embedding models',
    check: () => ping(`${EMBED_URL}/models`), up: () => startModel('embedder'), down: () => stopModel('embedder'),
  },
  qdrant: {
    name: 'Qdrant', what: 'vector database · the chunks and their numbers', group: 'Databases',
    check: () => ping(`${QDRANT_URL}/readyz`), up: () => startContainer('qdrant', QDRANT_URL), down: () => stopContainer('qdrant'),
  },
  nextWord: {
    name: 'Small LLM', what: 'Qwen3-0.6B · writes word by word', group: 'Language models',
    check: () => ping(`${NEXT_URL}/health`), up: () => startModel('nextWord'), down: () => stopModel('nextWord'),
  },
  chat: { name: 'ChatGPT', what: 'writes the answers', group: 'Language models', check: () => chatAccounts().then(a => a.length > 0, () => false) },
  docling: {
    name: 'Docling', what: 'reads scanned PDFs (OCR)', group: 'Parsing',
    check: () => ping(`${env.DOCLING_URL ?? 'http://localhost:5001'}/health`), up: () => startContainer('docling', env.DOCLING_URL ?? 'http://localhost:5001'), down: () => stopContainer('docling'),
  },
  postgres: {
    name: 'Postgres', what: 'database with pgvector', group: 'Databases',
    check: () => Promise.race([sql`select 1`.then(() => true, () => false), sleep(1500).then(() => false)]),
    up: () => startContainer('postgres', env.DATABASE_URL ?? 'postgres://rag:rag@localhost:5433/rag'), down: () => stopContainer('postgres'),
  },
  redis: {
    name: 'Redis', what: 'key-value store · BullMQ keeps its queues here', group: 'Databases',
    check: async () => {
      const redis = connectRedis({ lazyConnect: true, connectTimeout: 1500, retryStrategy: () => null, maxRetriesPerRequest: 0 });
      try { await redis.connect(); return (await redis.ping()) === 'PONG'; } catch { return false; } finally { redis.disconnect(); }
    },
    up: () => startContainer('redis', env.REDIS_URL ?? 'redis://localhost:6379'), down: () => stopContainer('redis'),
  },
  embedderSmall: {
    name: 'Small embedder', what: 'Qwen3-Embedding-0.6B', group: 'Embedding models',
    check: () => ping(`${EMBED_URL_SMALL}/models`), up: () => startModel('embedderSmall'), down: () => stopModel('embedderSmall'),
  },
  reranker: {
    name: 'Reranker', what: 'Qwen3-Reranker-0.6B · reorders results', group: 'Language models',
    check: () => ping(`${RERANK_URL}/health`), up: () => startModel('reranker'), down: () => stopModel('reranker'),
  },
} satisfies Record<string, Service>;

export type ServiceId = keyof typeof SERVICES;

export async function checkServices(): Promise<Record<ServiceId, boolean>> {
  const ids = Object.keys(SERVICES) as ServiceId[];
  const ok = await Promise.all(ids.map(id => SERVICES[id].check()));
  return Object.fromEntries(ids.map((id, i) => [id, ok[i]])) as Record<ServiceId, boolean>;
}

/** Start or stop one service. */
export async function control(id: ServiceId, action: 'start' | 'stop') {
  const s: Service = SERVICES[id];
  const fn = action === 'start' ? s.up : s.down;
  if (!fn) throw new Error(`${s.name} has no ${action} button.`);
  await fn();
}
