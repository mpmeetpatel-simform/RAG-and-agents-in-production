// RAG Lab: the course app. `pnpm app`, then open http://localhost:4000
// It reads the lessons from modules/, runs the same step files you'd run in a terminal,
// and has a playground that uses the same lib/ code as the modules.
import { createUIMessageStream, createUIMessageStreamResponse, streamText, type ModelMessage } from 'ai';
import { getRequestListener } from '@hono/node-server';
import react from '@vitejs/plugin-react';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { createServer as createVite } from 'vite';
import { allChatAccounts, chatModel, thinking, chatModelDetails, chatModelName, chatUsage, embed, EMBED_MODEL, embedQuery, listChatModels, signInState, signOut, startSignIn } from '../lib/ai.ts';
import { buildPrompt, SYSTEM } from '../lib/answer.ts';
import { checkServices, control, freePort, SERVICES, type ServiceId } from '../lib/services.ts';
import { sql } from '../lib/db.ts';
import { round, type Call } from '../lib/calls.ts';
import * as qdrant from '../lib/qdrant.ts';
import { SIMFORM_DOCS, doclingUp, indexAll, K, retrieve } from '../lib/rag.ts';
import { pgCopy } from '../lib/pgcopy.ts';
import { DOCS, listFiles } from '../lib/ingest.ts';
import * as ch4 from '../lib/background.ts';
import * as ch5 from '../lib/guard.ts';
import { allowedFor, chapterFiles, keysOf, maySee, people, rules } from '../lib/access.ts';
import { answer } from '../lib/answer.ts';
import * as ch6 from '../lib/agentic.ts';
import { runAgent, type AgentEvent } from '../lib/agent.ts';
import { hasSearchKey, WEB_SYSTEM, WEB_TOOLS } from '../lib/web.ts';
import * as ch7 from '../lib/harness.ts';
import { writeFile } from 'node:fs/promises';
import { LARGE, noorsUpload } from '../data/make-legal.ts';
import { PHASES, readCourse, readModule, ROOT, stepPath } from './course.ts';
import { dbSnapshot, queueSnapshot, sampleRows } from './inspect.ts';
import { BUILT_IN, live, type LiveId } from './live.ts';
import { SIMFORM } from '../data/corpus.ts';
import { router } from './router.ts';
import { networkInterfaces } from 'node:os';

const json = (data: unknown, status = 200) => Response.json(data, { status });
const PARSE_FILES = ['employee-handbook-2026.pdf', 'overtime-policy.pdf', 'it-helpdesk-guide.html', 'leave-policy.docx', 'benefits-overview.xlsx'];

const fail = (e: unknown, status = 500) => json({ error: (e as Error).message ?? String(e), calls: (e as { calls?: Call[] })?.calls }, status);

/** ?m=04 → 4: show the database as it is at that module (no m: all of it). */
const upto = (req: Request) => Number(new URL(req.url).searchParams.get('m') ?? 99) || 99;

/** Run a step file and stream what it prints, exactly like the terminal. The last line is "\0<exit code>". */
async function runStep(folder: string, file: string, args: string[]) {
  const path = await stepPath(folder, file);
  if (!path) return fail(new Error('No such step'), 404);
  const proc = spawn(process.execPath, [path, ...args], { cwd: ROOT, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
  const exited = new Promise<number>(resolve => proc.on('close', code => resolve(code ?? 1)));
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const pump = async (stream: AsyncIterable<Buffer>) => {
        const decoder = new TextDecoder();
        for await (const chunk of stream) controller.enqueue(encoder.encode(stripVTControlCharacters(decoder.decode(chunk, { stream: true }))));
      };
      await Promise.all([pump(proc.stdout), pump(proc.stderr)]);
      controller.enqueue(encoder.encode(`\n\0${await exited}`));
      controller.close();
    },
    cancel() { proc.kill(); },
  });
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}

/** The scoreboard file as rows. */
async function scoreboard() {
  const file = join(ROOT, 'SCOREBOARD.md');
  if (!existsSync(file)) return [];
  return (await readFile(file, 'utf8')).split('\n').filter(l => /^\| \d{4}-/.test(l)).map(l => {
    const [date, module, setup, recall5, hit1, mrr, correct, p95] = l.split('|').slice(1, -1).map(c => c.trim());
    return { date, module, setup, recall5: Number(recall5), hit1: Number(hit1), mrr: Number(mrr), correct: correct ? Number(correct) : null, p95 };
  });
}

type ChatBody = {
  chapter?: 3 | 4; // whose SimAI answers: chapter 3's collection (ch03) or chapter 4's (ch04)
  store?: 'qdrant' | 'postgres'; // where it searches: Qdrant, or the same chunks in Postgres + pgvector (lib/pgcopy.ts)
  question: string; history?: { role: 'user' | 'assistant'; content: string }[]; account?: string; model?: string;
  effort?: string; // reasoning effort, if the model offers it (low … max)
};

/** The playground: basic RAG (chapter 3). Embed the question, find the nearest chunks in Qdrant, prompt, answer.
 *  Each step is sent to the browser as it happens, with what it really did. Chapter 4's tab searches its own collection. */
const copies = { 3: pgCopy(qdrant.ch3), 4: pgCopy(ch4.store) };
function chat(body: ChatBody) {
  const store = body.chapter === 4 ? ch4.store : qdrant.ch3, copy = copies[body.chapter === 4 ? 4 : 3];
  const inPostgres = body.store === 'postgres';
  const stream = createUIMessageStream({
    async execute({ writer }) {
      const step = (id: string, data: Record<string, unknown>) => writer.write({ type: `data-step`, id, data: { id, ...data } } as never);
      const run = async <T,>(id: string, label: [string, string], detail: string, fn: () => Promise<T>, done: (r: T) => string) => {
        step(id, { label: label[0], detail, state: 'running' });
        const t = performance.now(), result = await fn();
        step(id, { label: label[1], detail: done(result), ms: performance.now() - t, state: 'done' });
        return result;
      };
      const started = performance.now();
      try {
        const question = body.question;
        const { model, account } = await chatModel({ account: body.account || undefined, model: body.model || undefined });
        const modelId = (model as { modelId?: string }).modelId ?? '';
        const history: ModelMessage[] = (body.history ?? []).slice(-6);

        const vector = await run('embed', ['Embedding the question', 'Embedded the question'], EMBED_MODEL,
          () => embedQuery(question), v => `${EMBED_MODEL} · ${v.length.toLocaleString('en')} numbers`);
        writer.write({ type: 'data-embedding', data: { model: EMBED_MODEL, vector: round(vector) } } as never);
        if (inPostgres) {
          writer.write({ type: 'data-query', data: { store: 'postgres', url: `Postgres + pgvector · table ${copy.table} · $1 = the numbers above`, body: copy.searchSql() } } as never);
        } else {
          const request = { ...qdrant.searchRequest(vector, K), query: `[the ${vector.length.toLocaleString('en')} numbers above]` };
          writer.write({ type: 'data-query', data: { store: 'qdrant', url: `POST ${qdrant.QDRANT_URL}/collections/${store.name}/points/query`, body: JSON.stringify(request, null, 2) } } as never);
        }
        const where = inPostgres ? 'Postgres' : 'Qdrant';
        const hits = await run('search', [`Searching ${where}`, `Searched ${where}`], `nearest ${K}`,
          () => (inPostgres ? copy.nearest(vector, K) : retrieve(question, K, vector, store)), h => `${h.length} nearest chunks`);
        writer.write({ type: 'data-sources', data: hits } as never);

        const user = buildPrompt(question, hits);
        writer.write({ type: 'data-prompt', data: { system: SYSTEM, history, user } } as never);
        step('prompt', { label: 'Built the prompt', detail: `rules + ${history.length ? `${history.length} earlier messages + ` : ''}${hits.length} sources + question`, state: 'done' });

        const effort = body.effort || undefined;
        step('answer', { label: 'Asked the model', detail: `${modelId} · ${account}${effort ? ` · effort ${effort}` : ''}`, state: 'running' });
        const t = performance.now();
        let first: number | null = null;
        const result = streamText({
          model, system: SYSTEM, messages: [...history, { role: 'user', content: user }], providerOptions: thinking(effort),
          onChunk: ({ chunk }) => { if (first === null && chunk.type === 'text-delta') first = performance.now() - t; },
        });
        writer.merge(result.toUIMessageStream());
        await result.text;
        const u = await result.usage;
        writer.write({ type: 'data-usage', data: { model: modelId, account, effort: effort ?? 'default', input: u.inputTokens ?? 0, output: u.outputTokens ?? 0, reasoning: u.outputTokenDetails?.reasoningTokens ?? 0, firstMs: first, ms: performance.now() - t } } as never);
        step('answer', { label: 'Answered', detail: `${modelId} · ${account}${effort ? ` · effort ${effort}` : ''}`, ms: performance.now() - t, state: 'done' });
      } finally {
        step('total', { label: 'Total', ms: performance.now() - started, state: 'done', hidden: true });
      }
    },
    onError: e => (e as Error).message ?? String(e),
  });
  return createUIMessageStreamResponse({ stream });
}

/** Index Simform's files into Qdrant, one JSON line per file as it's done, then a last line with the total. */
function indexStream() {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(c) {
      const line = (o: unknown) => c.enqueue(enc.encode(JSON.stringify(o) + '\n'));
      try {
        const ocr = await doclingUp();
        line({ kind: 'start', ocr });
        await indexAll({ ocr, onFile: r => line({ kind: 'file', ...r }) });
        line({ kind: 'done', chunks: await qdrant.count() });
      } catch (e) { line({ kind: 'error', error: (e as Error).message }); }
      c.close();
    },
  });
  return new Response(body, { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
}

// ------------------------------------------------------------------ chapter 4's Playground tab
// Its own data only (lib/space.ts): files in data/large/ch04/, Redis keys ch04:…, Qdrant collection ch04.
// The app runs workers for its queue as soon as the tab is opened; steps and `pnpm worker` can add more.
let ch4Worker: ReturnType<typeof ch4.startIndexWorkers> | null = null;
const worker4 = () => (ch4Worker ??= ch4.startIndexWorkers({ concurrency: 2 }));
const ch4Api = (fn: (req: Request) => Promise<unknown>) => async (req: Request) => {
  try { worker4(); return json(await fn(req)); } catch (e) { return fail(e, 503); }
};

// An older copy of the app (or anything else) on the port? Stop it, so this one always starts.
const PORT = Number(process.env.PORT ?? 4000);
await freePort(PORT);

// Helper to find your machine's local network IP
function getNetworkIP(): string | null {
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      // Skip internal (127.0.0.1) and non-IPv4 addresses
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

// The API. Everything else (the page, its scripts and styles) comes from Vite, below.
// ------------------------------------------------------------------ chapter 5's Playground tab and visuals
// Its own data only: Qdrant collection ch05, Postgres schema ch05, embeddings cached in data/large/ch05/.
type Ask5 = { store: 'qdrant' | 'postgres'; as: string | null; question: string; filter?: boolean; connectAs?: ch5.ConnectAs };
const strip = (h: ch5.Found) => ({ path: h.path, heading: h.heading, content: h.content, allowed: h.allowed, score: h.score, title: h.title, page: h.page });

async function search5(b: Ask5) {
  const keys = keysOf(b.as);
  if (!keys) return { keys: null }; // logged out: stopped before any search
  const filter = b.filter !== false, vector = await embedQuery(b.question);
  const hits = b.store === 'qdrant' ? await ch5.searchQdrant(vector, filter ? keys : null)
    : await ch5.searchPostgres(vector, keys, { filter, as: b.connectAs ?? ch5.CHAT_USER });
  // What was sent, built by the same code that sent it.
  const sent = b.store === 'qdrant' ? ch5.qdrantSent(filter ? keys : null) : ch5.searchSql(filter, keys, b.connectAs ?? ch5.CHAT_USER);
  // Teacher view: what the same search returns with no rules at all, minus what this person may see. Real SimAI never runs this.
  const all = b.store === 'qdrant' ? await ch5.searchQdrant(vector, null) : await ch5.searchPostgres(vector, keys, { filter: false, as: 'rag' });
  const seen = new Set(hits.map(h => `${h.path}#${h.heading}`));
  const hidden = all.filter(h => !maySee(keys, h.allowed) && !seen.has(`${h.path}#${h.heading}`)).map(strip);
  return { keys, sent, hits: hits.map(h => ({ ...strip(h), leak: !maySee(keys, h.allowed) })), hidden };
}

// ------------------------------------------------------------------ chapter 6's two Playground tabs and visuals
// The web agent (no data of its own), and SimAI v4 over Postgres schema ch06. Both stream what happens, one JSON line per event.
function ndjson(fn: (send: (o: unknown) => void) => Promise<void>) {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(c) {
      const send = (o: unknown) => c.enqueue(enc.encode(JSON.stringify(o) + '\n'));
      try { await fn(send); } catch (e) { send({ type: 'error', error: (e as Error).message ?? String(e) }); }
      c.close();
    },
  });
  return new Response(body, { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
}
const steps = (n: unknown) => Math.max(1, Math.min(10, Number(n) || 6));

/** SimAI v3 on chapter 6's files, told as events too: the code runs one search with the whole question, then the LLM answers. */
async function oneSearch6(question: string, who: NonNullable<ReturnType<typeof ch6.person>>, send: (e: AgentEvent | Record<string, unknown>) => void) {
  const t = performance.now();
  send({ type: 'start', question, system: '', tools: [], maxSteps: 1, model: '' });
  send({ type: 'call', step: 0, id: 'one', tool: 'search_files', input: { query: question }, by: 'code' });
  const hits = await ch6.searchFiles(question, who.keys);
  send({ type: 'result', step: 0, id: 'one', tool: 'search_files', ms: Math.round(performance.now() - t),
    show: hits.map((h, i) => ({ n: i + 1, path: h.path, title: h.title, heading: h.heading, content: h.content, score: h.score, covers: ch6.covers(h) })) });
  send({ type: 'step', step: 1, messages: 1 });
  const { text } = await ch6.oneSearch(question, who);
  send({ type: 'text', step: 1, delta: text });
  send({ type: 'done', text, steps: 1, calls: 1, ms: Math.round(performance.now() - t), stopped: false });
}

const api = router({
  '/api/course': async () => { const modules = await readCourse(); return json({ phases: PHASES.filter(ph => modules.some(m => m.phase === ph.n)), modules }); },
  '/api/modules/:folder': async req => { try { return json(await readModule(req.params.folder)); } catch (e) { return fail(e, 404); } },
  '/api/source/:folder/:file': async req => {
    const path = await stepPath(req.params.folder, req.params.file);
    if (!path) return fail(new Error('No such step'), 404);
    const text = (await readFile(path, 'utf8')).replace(/^\/\/ @.*\n/gm, ''); // tags are for the app, not for reading
    return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  },
  // The step workbench: the real database and queues, right now.
  '/api/db': async req => { try { return json(await dbSnapshot(upto(req))); } catch (e) { return fail(e, 503); } },
  '/api/db/:table': async req => { try { return json(await sampleRows(req.params.table, upto(req))); } catch (e) { return fail(e, 404); } },
  '/api/queues': async () => { try { return json(await queueSnapshot()); } catch (e) { return fail(e, 503); } },
  '/api/run': { POST: async req => { const { folder, file, args } = await req.json(); return runStep(folder, file, Array.isArray(args) ? args.map(String) : []); } },
  '/api/status': async () => json(await checkServices()),
  // Setup page: start/stop services, sign ChatGPT accounts in and out.
  '/api/services': async () => {
    const status = await checkServices();
    return json([
      ...Object.entries(SERVICES).map(([id, s]) => ({ id, name: s.name, what: s.what, group: s.group, ok: status[id as ServiceId], button: 'up' in s })),
      ...Object.entries(BUILT_IN).map(([id, { needs, ...s }]) => ({ id, ...s, ok: needs ? status[needs] : true, button: false, builtIn: true, note: needs ? `runs on ${SERVICES[needs].name}` : 'built in' })),
    ]);
  },
  // Setup's “look inside”: what a service holds right now. ?pick= chooses a table, collection or file, ?offset= pages, ?text= tries the embedder.
  '/api/live/:id': async req => {
    const id = req.params.id as LiveId, q = new URL(req.url).searchParams;
    if (!(id in SERVICES) && !(id in BUILT_IN)) return fail(new Error('Unknown service'), 404);
    try { return json(await live(id, { pick: q.get('pick') ?? undefined, text: q.get('text') ?? undefined, offset: Number(q.get('offset') ?? 0) || 0 })); } catch (e) { return fail(e, 503); }
  },
  '/api/services/:id': {
    POST: async req => {
      const id = req.params.id as ServiceId, { action } = await req.json();
      if (!(id in SERVICES) || !['start', 'stop'].includes(action)) return fail(new Error('Unknown service or action'), 400);
      try { await control(id, action); return json({ ok: true }); } catch (e) { return fail(e); }
    },
  },
  '/api/chatgpt': async () => { try { return json(await allChatAccounts()); } catch (e) { return fail(e); } },
  '/api/chatgpt/signin': {
    POST: async req => {
      const { name } = await req.json();
      if (typeof name !== 'string' || !/^[\w-]{1,40}$/.test(name)) return fail(new Error('Use a short name: letters, numbers, - or _.'), 400);
      try { return json(await startSignIn(name)); } catch (e) { return fail(e); }
    },
  },
  '/api/chatgpt/signin/:id': req => json(signInState(req.params.id) ?? { state: 'failed', error: 'This sign-in expired. Start again.' }),
  '/api/chatgpt/signout': { POST: async req => { const { name } = await req.json(); await signOut(String(name)); return json({ ok: true }); } },
  '/api/scoreboard': async () => json(await scoreboard()),
  '/api/models': async () => { try { return json(await listChatModels()); } catch (e) { return fail(e, 503); } },
  '/api/models/details': async () => { try { return json({ default: await chatModelName(), accounts: await chatModelDetails() }); } catch (e) { return fail(e, 503); } },
  '/api/usage': async () => { try { return json(await chatUsage()); } catch (e) { return fail(e, 503); } },
  '/api/documents': async () => {
    try {
      return json(await sql`select d.id, d.path, d.title, count(c.id)::int as chunks from documents d left join chunks c on c.document_id = d.id group by d.id order by d.path`);
    } catch (e) { return fail(e, 503); }
  },
  '/api/documents/:id': async req => {
    try {
      return json(await sql`select id, n, heading, page, content from chunks where document_id = ${Number(req.params.id)} order by n`);
    } catch (e) { return fail(e, 503); }
  },
  '/api/chat': { POST: async req => chat((await req.json()) as ChatBody) },
  // Chapter 4's tab: what the queue and SimAI's file list hold, and every way to change a file.
  '/api/ch4': ch4Api(async () => ({ ...(await ch4.snapshot()), concurrency: worker4().concurrency })),
  '/api/ch4/upload': { POST: ch4Api(async req => {
    const form = await req.formData();
    const files = await Promise.all(form.getAll('files').filter((f): f is File => typeof f !== 'string')
      .map(async f => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    return { queued: await ch4.uploadBytes(files, await doclingUp()) };
  }) },
  '/api/ch4/seed': { POST: ch4Api(async req => {
    const { set, count } = (await req.json()) as { set: 'simform' | 'legal'; count?: number };
    const ocr = await doclingUp();
    if (set === 'simform') return { queued: await ch4.uploadFiles(await listFiles(SIMFORM_DOCS), DOCS, { ocr }) };
    return { queued: await ch4.uploadFiles((await noorsUpload()).slice(0, Math.max(1, Math.min(3000, Number(count) || 100))), LARGE, { ocr }) };
  }) },
  '/api/ch4/file': {
    GET: ch4Api(async req => ({ text: await ch4.readText(new URL(req.url).searchParams.get('name') ?? '') })),
    POST: ch4Api(async req => {
      const { action, name, text } = (await req.json()) as { action: 'again' | 'edit' | 'duplicate' | 'delete'; name: string; text?: string };
      if (action === 'again') return { queued: await ch4.queueAgain([name]) };
      if (action === 'edit') return { queued: await ch4.editFile(name, String(text ?? '')) };
      if (action === 'duplicate') return { queued: [await ch4.duplicateFile(name)] };
      if (action === 'delete') { await ch4.deleteFile(name); return { queued: [name] }; }
      throw new Error('Unknown action');
    }),
  },
  '/api/ch4/workers': { POST: ch4Api(async req => {
    const { concurrency, paused } = (await req.json()) as { concurrency?: number; paused?: boolean };
    if (concurrency) worker4().concurrency = Math.max(1, Math.min(16, Math.round(concurrency)));
    if (paused !== undefined) await ch4.setPaused(paused);
    return { ok: true };
  }) },
  // Stop this app's worker first: a job finishing after the reset would write its file back into the list.
  '/api/ch4/reset': { POST: ch4Api(async () => {
    const w = ch4Worker; ch4Worker = null;
    await w?.close(true);
    await ch4.resetChapter();
    return { ok: true };
  }) },
  '/api/ch5': async () => {
    const all = chapterFiles();
    const special = all.filter(p => !allowedFor(p).includes('role:employee')).map(path => ({ path, allowed: allowedFor(path) }));
    return json({ people: people(), rules: rules(), special, others: all.length - special.length, counts: await ch5.counts() });
  },
  '/api/ch5/index': { POST: async req => { const { store } = await req.json(); try { return json({ chunks: store === 'postgres' ? await ch5.fillPostgres() : await ch5.fillQdrant() }); } catch (e) { return fail(e, 503); } } },
  '/api/ch5/reset': { POST: async req => { const { store } = await req.json(); try { await ch5.reset(store); return json({ ok: true }); } catch (e) { return fail(e, 503); } } },
  '/api/ch5/search': { POST: async req => { try { return json(await search5((await req.json()) as Ask5)); } catch (e) { return fail(e, 503); } } },
  // `as`: who is asking (SimAI v3 knows). Left out, SimAI doesn't know who asks, like v2.
  '/api/ch5/answer': { POST: async req => { const { question, hits, as } = await req.json(); try { return json({ text: await answer(String(question), hits, people().find(p => p.id === as)) }); } catch (e) { return fail(e, 503); } } },
  // The lesson's “where does the check go?” visual: the same question, as Aman, checked four ways.
  '/api/ch5/compare': { POST: async req => {
    const { question, as = 'aman' } = await req.json();
    try {
      const keys = keysOf(as)!, vector = await embedQuery(String(question));
      const nearest = await ch5.searchQdrant(vector, null), inside = await ch5.searchQdrant(vector, keys);
      const guard = await ch5.searchPostgres(vector, keys, { filter: false }).catch(() => null);
      const admin = await ch5.searchPostgres(vector, keys, { filter: false, as: 'rag' }).catch(() => null);
      const ranked = await ch5.searchQdrant(vector, null, 10); // the closest 10, nothing removed: to show the order
      return json({ keys, nearest: nearest.map(strip), inside: inside.map(strip), guard: guard?.map(strip) ?? null, admin: admin?.map(strip) ?? null, ranked: ranked.map(strip) });
    } catch (e) { return fail(e, 503); }
  } },
  '/api/ch6': async () => json({
    people: ch6.people6(), chunks: await ch6.count(), searchKey: hasSearchKey(), today: ch6.TODAY, question: ch6.SAMS_QUESTION, needed: ch6.NEEDED,
    webSystem: WEB_SYSTEM, webTools: WEB_TOOLS.map(({ name, description, input }) => ({ name, description, input })),
  }),
  '/api/ch6/index': { POST: async () => { try { return json({ chunks: await ch6.index() }); } catch (e) { return fail(e, 503); } } },
  '/api/ch6/reset': { POST: async () => { try { await ch6.reset(); return json({ ok: true }); } catch (e) { return fail(e, 503); } } },
  '/api/ch6/web': { POST: async req => {
    const { question, maxSteps } = await req.json();
    return ndjson(async send => { await runAgent({ system: WEB_SYSTEM, question: String(question), tools: WEB_TOOLS, maxSteps: steps(maxSteps), onEvent: send }); });
  } },
  // mode “one”: SimAI v3, one search. mode “agent”: SimAI v4. `as`: who is logged in (their keys never come from the browser).
  '/api/ch6/rag': { POST: async req => {
    const { question, as, mode, maxSteps } = await req.json();
    const who = ch6.person(String(as));
    if (!who) return fail(new Error('Log in as someone first.'), 400);
    return ndjson(async send => {
      if (mode === 'one') return oneSearch6(String(question), who, send);
      const run = await ch6.agent(String(question), who, { maxSteps: steps(maxSteps), onEvent: send });
      send({ type: 'pages', pages: run.pages.map((h, i) => ({ n: i + 1, path: h.path, title: h.title, heading: h.heading, content: h.content })) });
    });
  } },
  // Chapter 7: the same agents, with a tool down on purpose, with or without the harness. No data of its own: schema ch06.
  '/api/ch7': async () => json({ chunks: await ch6.count(), searchKey: hasSearchKey(), today: ch6.TODAY, people: ch6.people6() }),
  // agent “web”: chapter 6's first agent (step 01). agent “simai”: SimAI as `as`. `dateAt: 'top'` puts the time at the top.
  '/api/ch7/run': { POST: async req => {
    const { agent, question, as, down, harness, dateAt } = await req.json();
    const o = { down: !!down, harness: !!harness, dateAt: dateAt === 'top' ? 'top' as const : 'end' as const };
    if (agent === 'web') return ndjson(async send => { await ch7.webAgent(String(question), { ...o, onEvent: send }); });
    const who = ch6.person(String(as));
    if (!who) return fail(new Error('Log in as someone first.'), 400);
    return ndjson(async send => { await ch7.simai(String(question), who, { ...o, onEvent: send }); });
  } },
  '/api/ch7/cache': { POST: async () => ndjson(async send => { await ch7.cacheTest(6, row => send({ type: 'row', ...row })); }) },
  '/api/ch7/bench': { POST: async () => ndjson(async send => {
    const rows = await ch7.loadHarnessQuestions();
    send({ type: 'questions', questions: rows.map(q => ({ q: q.q, as: q.as ?? null })) });
    for (const q of rows) send({ type: 'row', ...(await ch7.testOne(q, ch6.people6())) });
  }) },
  // Setup → TinyFish: save the search key into .env (and use it at once).
  '/api/ch6/key': { POST: async req => {
    const { key } = await req.json();
    if (typeof key !== 'string' || !/^[\w.-]{8,200}$/.test(key.trim())) return fail(new Error('That doesn’t look like a TinyFish key.'), 400);
    const file = join(ROOT, '.env'), text = existsSync(file) ? await readFile(file, 'utf8') : '';
    const line = `TINYFISH_API_KEY=${key.trim()}`;
    await writeFile(file, /^TINYFISH_API_KEY=.*$/m.test(text) ? text.replace(/^TINYFISH_API_KEY=.*$/m, line) : `${text.replace(/\n?$/, '\n')}${line}\n`);
    process.env.TINYFISH_API_KEY = key.trim();
    return json({ ok: true });
  } },
  // The playground's store: how many chunks Qdrant holds, and a button to index Simform's files.
  '/api/index': {
    GET: async () => { try { return json({ chunks: await qdrant.count(), files: (await listFiles(SIMFORM_DOCS)).length }); } catch (e) { return fail(e, 503); } },
    POST: async () => indexStream(),
  },
});

// One HTTP server: /api/… goes to the routes above, everything else to Vite, which serves app/web/index.html and
// compiles the React code (.tsx) for the browser as it's asked for. Edit a file in app/web/ and the page updates.
const handleApi = getRequestListener(async (req, { incoming }) =>
  (await api(req, { ip: incoming.socket.remoteAddress ?? 'unknown' })) ?? json({ error: 'Not found' }, 404));
const server = createServer((req, res) => (req.url?.startsWith('/api/') ? handleApi(req, res) : vite.middlewares(req, res)));
const vite = await createVite({
  root: join(ROOT, 'app', 'web'), configFile: false, plugins: [react()], logLevel: 'warn',
  server: { middlewareMode: true, hmr: { server } }, // live updates over this server's own port
});
await new Promise<void>(resolve => server.listen(PORT, '0.0.0.0', resolve));

console.log(`------------------------- RAG Lab ----------------------------`);
console.log(`(local: http://localhost:${PORT})`);
console.log(`(network: http://${getNetworkIP()}:${PORT})`);
console.log(`--------------------------------------------------------------`);
