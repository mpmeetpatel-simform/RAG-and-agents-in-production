// Behind the scenes: every model call and search, written down exactly as it was sent and what came back,
// so the app's playgrounds can show it, live. Outside `recording()` nothing is kept (scripts pay nothing for it).
import { AsyncLocalStorage } from 'node:async_hooks';

type Msg = { role: string; content: string };
export type LlmCall = {
  kind: 'llm'; title: string; ms: number; model: string; url: string; account?: string; effort?: string;
  system?: string; messages: Msg[]; options?: Record<string, unknown>; tools?: string[];
  state?: 'running' | 'done' | 'error'; error?: string;
  reasoning?: string;                                  // the model's thinking, as the summary ChatGPT sends while it thinks
  thinks?: boolean;                                    // it started thinking (ChatGPT doesn't always send a summary of it)
  toolCalls?: { name: string; input: unknown }[];      // tools it asked the app to run
  text: string; usage?: { input: number; output: number; reasoning: number }; firstMs?: number;
};
export type Call = LlmCall | ({ title: string; ms: number } & (
  | { kind: 'embed'; model: string; url: string; texts: string[]; dims: number; vector: number[] }
  | { kind: 'search'; how: string; sql: string; settings: string[]; params: string[]; rows: { title: string; heading: string; score: number }[] }
  | { kind: 'rerank'; model: string; url: string; options: Record<string, unknown>; prompt: string; scores: { heading: string; yes: number; ms: number }[] }
  | { kind: 'tool'; name: string; input: string; output: string }
  | { kind: 'note'; detail: string }
));

type Recorder = { calls: Call[]; onChange?: (i: number, call: Call) => void };
const store = new AsyncLocalStorage<Recorder>();

/** Write one call down (only while recording). Returns it, so a running call can be filled in and `changed()` later. */
export function record<C extends Call>(call: C): C {
  const r = store.getStore();
  if (r) { r.calls.push(call); r.onChange?.(r.calls.length - 1, call); }
  return call;
}

/** A recorded call got more (thinking, text, tool calls, its usage): tell whoever is watching. */
export function changed(call: Call) {
  const r = store.getStore();
  const i = r?.calls.indexOf(call) ?? -1;
  if (i >= 0) r!.onChange?.(i, call);
}

/** Run `fn` and return every call it made, in order. `onChange` hears each call as it starts and grows. */
export async function recording<T>(fn: () => Promise<T>, onChange?: Recorder['onChange']): Promise<{ result: T; calls: Call[] }> {
  const calls: Call[] = [];
  try { return { result: await store.run({ calls, onChange }, fn), calls }; }
  catch (e) { throw Object.assign(e as object, { calls }); }
}

export const round = (v: number[]) => v.map(x => Math.round(x * 1000) / 1000);
export const since = (t: number) => Math.round(performance.now() - t);
