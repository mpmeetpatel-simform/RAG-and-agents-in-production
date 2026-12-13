// Chapter 3: what goes wrong when you put an LLM behind a chat. Pure TypeScript over Simform's texts, no model:
// the step files print it and the visuals show it, from the same code.
import { SIMFORM, UPDATES } from '../data/corpus.ts';

/** Rough token count: about 4 characters per token for English (step 06 of chapter 2 checks it on a real tokenizer). */
export const estimate = (text: string) => Math.ceil(text.length / 4);

// ---------------------------------------------------------------- Stateless: the app sends the chat, every time
export type Msg = { role: 'system' | 'user' | 'assistant'; content: string };
export const CHAT_SYSTEM = 'You are Simform\'s HR assistant. Answer in one or two short sentences.';
export const LEO_CHAT = ["Hi, I'm Leo. I run Simform's Support team.", "I'd like to take two weeks off in August.", "What's my name, and which team do I run?"];

/** SIMULATED model. Like a real one, it can only use what is in the request it's sent; it has no other memory. */
export function simulatedReply(request: Msg[]): string {
  const last = request.at(-1)!.content, all = request.map(m => m.content).join('\n');
  if (/my name/i.test(last)) {
    if (!/I'm Leo/.test(all)) return "I don't know. This message is all I can see, and it doesn't say.";
    return /Support/.test(all) ? "You're Leo, and you run Simform's Support team." : "You're Leo.";
  }
  if (/I'm Leo/.test(last)) return 'Nice to meet you, Leo. How can I help?';
  if (/August/.test(last)) return 'Good plan. Ask your manager early: August is popular.';
  return 'How can I help?';
}

/** One chat, sent two ways. Returns the exact request (`messages`) each turn sends, and the reply. */
export function runChat(sendWholeChat: boolean, messages = LEO_CHAT) {
  const history: Msg[] = [], turns: { request: Msg[]; reply: string; tokens: number }[] = [];
  for (const text of messages) {
    const mine: Msg = { role: 'user', content: text };
    const request: Msg[] = [{ role: 'system', content: CHAT_SYSTEM }, ...(sendWholeChat ? history : []), mine];
    const reply = simulatedReply(request);
    turns.push({ request, reply, tokens: estimate(request.map(m => m.content).join('\n')) });
    history.push(mine, { role: 'assistant', content: reply });
  }
  return turns;
}

// ---------------------------------------------------------------- The context window: how much fits in one request
/** Simform's files with their size in tokens (estimated from their text). */
export const FILES = SIMFORM.map(d => ({ path: d.path, title: d.title, tokens: estimate((d.md ?? '') + (d.rows ?? []).flat().join(' ')) }))
  .sort((a, b) => b.tokens - a.tokens);
export const ALL_TOKENS = FILES.reduce((s, f) => s + f.tokens, 0);

/** Context windows, with where each number comes from. */
export const WINDOWS = [
  { name: 'GPT-2 (2019)', tokens: 1_024, source: 'its config: n_ctx' },
  { name: 'Qwen3-0.6B, as Setup starts it', tokens: 4_096, source: 'lib/services.ts: -c 4096' },
  { name: 'Qwen3-0.6B, at most', tokens: 32_768, source: 'its model card' },
];

// ---------------------------------------------------------------- Leo's questions and the pages that answer them
const section = (md: string, heading: string) => md.split(/\n(?=## )/).find(s => s.startsWith(`## ${heading}`))!.replace(/^## .+\n/, '').trim();
const handbook = SIMFORM.find(d => d.title === 'Simform Employee Handbook 2026')!.md!;
const parental = UPDATES.find(d => d.title.startsWith('Parental Leave Policy'))!;

export const PAGES = [
  { question: 'How many vacation days do I get?', source: { title: 'Simform Employee Handbook 2026', heading: 'Employee Handbook › Annual leave', content: section(handbook, 'Annual leave') } },
  { question: "We're having a baby in May. How long can I take off?", source: { title: parental.title, heading: `${parental.title} › How much leave`, content: section(parental.md!, 'How much leave') } },
  { question: "I'm ill. Do I need a doctor's note?", source: { title: 'Simform Employee Handbook 2026', heading: 'Employee Handbook › Sick leave', content: section(handbook, 'Sick leave') } },
];
