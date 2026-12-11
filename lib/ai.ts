// Every model call in the course goes through this file.
//   Embeddings → local llama-server (Qwen3-Embedding)          embed(), embedQuery()
//   Chat       → your ChatGPT account(s) through aisubs (npm)  chat(), chatModel()
import './env.ts';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { embedMany, streamText, type ModelMessage } from 'ai';
import { createSubscriptionAuth, type SubscriptionAccount } from 'aisubs';
import { defaultAiSubsDataDir, SqliteCredentialStore } from 'aisubs/node';
import { chatGptProvider } from 'aisubs/providers/chatgpt';
import { join } from 'node:path';
import { changed, record, round, since, type LlmCall } from './calls.ts';

const env = process.env;

// ================= Embeddings (local) =================

export const EMBED_MODEL = env.EMBED_MODEL ?? 'qwen3-embedding-4b';
export const EMBED_MODEL_SMALL = env.EMBED_MODEL_SMALL ?? 'qwen3-embedding-0.6b';

const embedders: Record<string, string> = {
  [EMBED_MODEL]: env.EMBED_URL ?? 'http://localhost:8082/v1',
  [EMBED_MODEL_SMALL]: env.EMBED_URL_SMALL ?? 'http://localhost:8083/v1',
};

export function embeddingModel(model: string) {
  const baseURL = embedders[model];
  if (!baseURL) throw new Error(`Unknown embedding model "${model}". Known: ${Object.keys(embedders).join(', ')}`);
  return createOpenAICompatible({ name: 'local', baseURL }).embeddingModel(model);
}

/** Turn texts into vectors. Sends them in batches of 32. */
export async function embed(texts: string[], model = EMBED_MODEL): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 32) {
    const values = texts.slice(i, i + 32), t = performance.now();
    const { embeddings } = await embedMany({ model: embeddingModel(model), values, maxRetries: 1 }).catch((e: Error) => {
      throw /connect|fetch failed|ECONNREFUSED/i.test(`${e.message} ${(e as { cause?: Error }).cause?.message ?? ''}`)
        ? new Error(`The embedder (${model}) isn't running at ${embedders[model]}. Start it on the app's Setup page.`) : e;
    });
    record({ kind: 'embed', title: values.length === 1 ? 'Embedded the question' : `Embedded ${values.length} texts`, model, url: `${embedders[model]}/embeddings`, texts: values, dims: embeddings[0]?.length ?? 0, vector: round(embeddings[0] ?? []), ms: since(t) });
    out.push(...embeddings);
  }
  return out;
}

/**
 * Qwen3's model card says questions should start with an instruction. Documents never get it.
 * Chapter 11 measures it on our documents; turn it on with QUERY_PREFIX=on in .env if it helps yours.
 */
export const QUERY_TASK = 'Given a question from an employee, retrieve passages from company documents that answer it';
export const asQuery = (question: string) => `Instruct: ${QUERY_TASK}\nQuery: ${question}`;

export const usePrefix = () => process.env.QUERY_PREFIX === 'on';

export async function embedQuery(question: string, model = EMBED_MODEL): Promise<number[]> {
  const [vector] = await embed([usePrefix() ? asQuery(question) : question], model);
  return vector!;
}

// ================= Chat (ChatGPT accounts through aisubs) =================
//
// aisubs (from npm) signs in to your ChatGPT account(s) and sends requests with them,
// right here in this process: no server, no port, no API key.
// Sign in on the app's Setup page, once per account (several accounts take turns).
// The sign-ins are saved in ~/.aisubs/aisubs.db, the same file the aisubs CLI uses.
// With several accounts, requests take turns, and when one account hits its
// limit (or is signed out) the same request is retried on the next account.

/** The aisubs client, created on first use (kept on globalThis so the app's hot reload doesn't drop a sign-in in progress). */
export function subscriptions(): ReturnType<typeof createSubscriptionAuth> {
  const g = globalThis as { __aisubs?: ReturnType<typeof createSubscriptionAuth> };
  g.__aisubs ??= createSubscriptionAuth({
    store: new SqliteCredentialStore(join(defaultAiSubsDataDir(), 'aisubs.db')),
    providers: [chatGptProvider()],
  });
  return g.__aisubs;
}

/** Every ChatGPT account aisubs knows, signed in or not (the app's Setup page). */
export async function allChatAccounts() {
  return (await subscriptions().listAccounts('chatgpt')).map(a => ({ name: a.accountKey, signedIn: a.authenticated, email: a.account?.email }));
}

/** Start a browser sign-in. Returns the ChatGPT page to open; poll signInState(id) until it's "complete". */
export async function startSignIn(name: string) {
  const login = await subscriptions().account('chatgpt', name).signIn();
  login.wait().catch(() => {}); // the result is read with signInState()
  if (login.prompt.mode !== 'browser') throw new Error(`Unexpected sign-in mode "${login.prompt.mode}".`);
  return { id: login.id, url: login.prompt.authorizationUri };
}
export const signInState = (id: string) => subscriptions().getLoginAttempt(id);
export const signOut = (name: string) => subscriptions().account('chatgpt', name).signOut();

/** The ChatGPT accounts to use: CHATGPT_ACCOUNTS from .env, or every signed-in account. */
export async function chatAccounts(): Promise<string[]> {
  const signedIn = (await subscriptions().listAccounts('chatgpt')).filter(a => a.authenticated).map(a => a.accountKey);
  const wanted = env.CHATGPT_ACCOUNTS?.split(',').map(s => s.trim()).filter(Boolean);
  const accounts = wanted?.length ? wanted.filter(a => signedIn.includes(a)) : signedIn;
  if (!accounts.length) throw new Error(`No ChatGPT account is signed in${wanted?.length ? ` (CHATGPT_ACCOUNTS=${wanted.join(',')})` : ''}.
Sign in on the app's Setup page (pnpm app, then Setup).`);
  return accounts;
}

/** For steps that need the chat model: if no account is signed in, say how and stop, without a stack trace. */
export async function needChat() {
  await chatAccounts().catch(e => { console.log(`This step needs the chat model.\n${(e as Error).message}`); process.exit(1); });
}

const account = (name: string) => subscriptions().account('chatgpt', name);

/** Every chat model each account offers (for the app's model picker). */
export async function listChatModels(): Promise<{ account: string; models: string[] }[]> {
  return Promise.all((await chatAccounts()).map(async name => {
    const catalog = await account(name).getModels();
    return { account: name, models: (catalog?.models ?? []).filter(m => m.selectable !== false).map(m => m.id) };
  }));
}

/** The same models with what the course shows about them: how much text fits (context window), reasoning efforts. */
export async function chatModelDetails() {
  return Promise.all((await chatAccounts()).map(async name => {
    const catalog = await account(name).getModels();
    return {
      account: name,
      models: (catalog?.models ?? []).filter(m => m.selectable !== false)
        .map(m => ({ id: m.id, name: m.name ?? m.id, contextWindow: m.contextWindow ?? null, maxOutput: m.maxOutputTokens ?? null, efforts: m.reasoningEfforts ?? [] })),
    };
  }));
}

/** How much of each account's ChatGPT limits is used, and when they reset (as ChatGPT reports it). */
export async function chatUsage() {
  return Promise.all((await chatAccounts()).map(async name => {
    const u = await account(name).getUsage().catch(() => null);
    return { account: name, plan: u?.plan ?? null, meters: u?.meters ?? [] }; // no email: the app only needs the meters
  }));
}

/** CHAT_MODEL from .env, or the first "mini" model your account offers. */
export async function chatModelName(name?: string): Promise<string> {
  if (env.CHAT_MODEL?.trim()) return env.CHAT_MODEL.trim();
  const acc = name ?? (await chatAccounts())[0]!;
  const models = (await listChatModels()).find(a => a.account === acc)?.models ?? [];
  const pick = models.find(m => /mini/.test(m)) ?? models[0];
  if (!pick) throw new Error(`ChatGPT account "${acc}" offers no models right now.`);
  return pick;
}

/**
 * ChatGPT speaks OpenAI's Responses API, with house rules: nothing is stored on their
 * side (store: false, so the model's reasoning comes back encrypted for the next step),
 * and the system prompt goes in `instructions`.
 * This fetch applies both, then lets aisubs send the request with the account's sign-in.
 */
function viaAccount(acc: SubscriptionAccount): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname.replace(/^\/v1\//, '');
    let body: string | undefined = request.body ? await request.text() : undefined;
    if (body && path === 'responses') {
      const json = JSON.parse(body);
      const system = (json.input ?? []).filter((m: any) => m.role === 'system' || m.role === 'developer');
      json.input = (json.input ?? []).filter((m: any) => !system.includes(m));
      json.instructions ??= system.map((m: any) => typeof m.content === 'string' ? m.content : m.content.map((c: any) => c.text).join('\n')).join('\n\n');
      json.store = false;
      json.include = [...new Set([...(json.include ?? []), 'reasoning.encrypted_content'])];
      body = JSON.stringify(json);
    }
    return acc.proxy(path, { method: request.method, headers: request.headers, body, signal: request.signal });
  }) as typeof fetch;
}

let turn = 0;
/** A chat model on the next account in line. Use with streamText (ChatGPT only answers streamed requests). */
export async function chatModel(opts: { account?: string; model?: string } = {}) {
  const accounts = await chatAccounts();
  const name = opts.account ?? accounts[turn++ % accounts.length]!;
  const provider = createOpenAI({ name: `chatgpt-${name}`, baseURL: 'https://chatgpt.aisubs/v1', apiKey: 'managed-by-aisubs', fetch: viaAccount(account(name)) });
  return { model: provider.responses(opts.model ?? (await chatModelName(name))), account: name };
}

/** Errors worth retrying on another account: rate limits, signed-out accounts, server hiccups. */
const worthAnotherAccount = (e: any) => {
  const status = e?.statusCode ?? e?.status ?? e?.lastError?.statusCode;
  return status === undefined || status === 401 || status === 403 || status === 429 || status >= 500;
};

export type AskOptions = { system?: string; messages: ModelMessage[]; model?: string; account?: string; effort?: string; title?: string };

/** One ChatGPT call on one account: the whole answer, what it cost, and how long it took. Written down for the app. */
export async function ask(o: AskOptions) {
  const { model, account } = await chatModel({ model: o.model, account: o.account });
  const t = performance.now();
  const call = record<LlmCall>({
    kind: 'llm', title: o.title ?? 'Asked ChatGPT', model: model.modelId, url: 'chatgpt.aisubs/v1/responses', account, effort: o.effort ?? 'default', system: o.system,
    messages: o.messages.map(m => ({ role: m.role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) })),
    state: 'running', reasoning: '', text: '', ms: 0,
  });
  const result = streamText({ model, system: o.system, messages: o.messages, maxRetries: 0, providerOptions: thinking(o.effort) });
  await follow(result.fullStream, call, t);
  const u = await result.usage;
  call.usage = { input: u.inputTokens ?? 0, output: u.outputTokens ?? 0, reasoning: u.outputTokenDetails?.reasoningTokens ?? 0 };
  call.state = 'done'; call.ms = since(t); changed(call);
  return { text: call.text, account, model: model.modelId, ms: call.ms, firstMs: call.firstMs, usage: call.usage };
}

/**
 * Ask for a summary of the model's thinking along with the answer. ChatGPT never shares the thinking itself,
 * only this summary, written while it thinks (more of it at higher effort, none for an easy question).
 */
export const thinking = (effort?: string) => ({
  openai: {
    reasoningSummary: 'auto',
    ...(effort ? { reasoningEffort: effort } : {}),
    // ChatGPT accounts keep nothing between requests (store: false). So when a tool loop sends the model's earlier
    // thinking back, it must send the thinking itself (encrypted, unreadable to us), not a reference to it.
    store: false,
    include: ['reasoning.encrypted_content'],
  },
});

/** Read a model's stream into a recorded call as it arrives: thinking, text, tool calls. Throws the model's error. */
export async function follow(stream: AsyncIterable<{ type: string }>, call: LlmCall, t: number) {
  for await (const p of stream) take(p, call, t);
}

/** One piece of a model's stream, added to its recorded call. */
export function take(p: { type: string }, call: LlmCall, t: number) {
  const x = p as any;
  if (x.type === 'reasoning-delta') call.reasoning = (call.reasoning ?? '') + x.text;
  else if (x.type === 'reasoning-start') { call.thinks = true; if (call.reasoning) call.reasoning += '\n\n'; }
  else if (x.type === 'text-delta') { call.firstMs ??= since(t); call.text += x.text; }
  else if (x.type === 'tool-call') (call.toolCalls ??= []).push({ name: x.toolName, input: x.input });
  else if (x.type === 'error') { call.state = 'error'; call.error = x.error?.message ?? String(x.error); call.ms = since(t); changed(call); throw x.error; }
  else return;
  call.ms = since(t);
  changed(call);
}

/** Ask the chat model and get the whole answer. Tries each ChatGPT account in turn until one answers. */
export async function chat(prompt: string, opts: { system?: string; model?: string; title?: string } = {}): Promise<string> {
  const accounts = await chatAccounts();
  let lastError: unknown;
  for (let i = 0; i < accounts.length; i++) {
    const account = accounts[turn++ % accounts.length]!;
    try {
      return (await ask({ system: opts.system, messages: [{ role: 'user', content: prompt }], model: opts.model, account, title: opts.title })).text;
    } catch (e) {
      lastError = e;
      if (!worthAnotherAccount(e) || accounts.length === 1) break;
      console.warn(`[chat] account "${account}" failed (${(e as Error).message}); trying the next one`);
    }
  }
  throw lastError;
}
