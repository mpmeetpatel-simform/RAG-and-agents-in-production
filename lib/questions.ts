// Better questions (chapter 9): use the chat model to turn what people type into better searches.
import { chat } from './ai.ts';
import { rrf, search, type Hit, type Mode, type SearchOptions } from './search.ts';

export type Turn = { role: 'user' | 'assistant'; content: string };

const lines = (text: string) => text.split('\n').map(l => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim()).filter(Boolean);

/** A follow-up like “and for part-timers?” becomes a question that makes sense on its own. */
export async function rewrite(question: string, history: Turn[]): Promise<string> {
  if (!history.length) return question;
  const talk = history.slice(-6).map(t => `${t.role === 'user' ? 'Employee' : 'Assistant'}: ${t.content}`).join('\n');
  const out = await chat(`Conversation so far:\n${talk}\n\nNew message: ${question}\n\nRewrite the new message as one complete question that makes sense without the conversation. Keep the employee's meaning. Reply with only the question.`, { title: 'Rewrote the question' });
  return out.trim() || question;
}

/** The same question asked three different ways: different words find different chunks. */
export async function multiQuery(question: string, n = 3): Promise<string[]> {
  const out = await chat(`Write ${n} different ways an employee could ask this, using different words (for example the formal HR term and the everyday one). One per line, nothing else.\n\nQuestion: ${question}`, { title: 'Wrote other ways to ask' });
  return [question, ...lines(out).slice(0, n)];
}

/** HyDE: write a made-up answer in the style of a policy document, then search with that instead of the question. */
export async function hyde(question: string): Promise<string> {
  const out = await chat(`Write two sentences that could appear in a company HR or IT policy and answer this question. Invent plausible details; they don't need to be right. Reply with only the sentences.\n\nQuestion: ${question}`, { title: 'Wrote a made-up answer (HyDE)' });
  return out.trim();
}

/** A question that asks two things becomes two questions, searched separately. */
export async function split(question: string): Promise<string[]> {
  const out = await chat(`If this message asks more than one thing, split it into separate complete questions, one per line. If it asks one thing, return it unchanged. Reply with only the question(s).\n\nMessage: ${question}`, { title: 'Split the question' });
  const parts = lines(out);
  return parts.length ? parts : [question];
}

/** Search for several queries and merge the lists (RRF, chapter 9). */
export async function searchAll(queries: string[], mode: Mode, o: SearchOptions = {}): Promise<Hit[]> {
  const lists = await Promise.all(queries.map(q => search(q, mode, { ...o, k: 10 })));
  return rrf(lists).slice(0, o.k ?? 5);
}

/** Split, then make sure every part gets places in the top k (not only the part with the strongest matches). */
export async function searchEachPart(parts: string[], mode: Mode, o: SearchOptions = {}): Promise<Hit[]> {
  const k = o.k ?? 5, per = Math.max(2, Math.ceil(k / parts.length));
  const lists = await Promise.all(parts.map(q => search(q, mode, { ...o, k: per })));
  const seen = new Set<number>();
  return lists.flat().filter(h => !seen.has(h.id) && seen.add(h.id)).slice(0, Math.max(k, per * parts.length));
}
