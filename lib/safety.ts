// Prompt injection (chapter 10): text inside a document that tries to give the LLM orders.
// Two defences: find it at ingest time, and tell the LLM that sources are never instructions (lib/answer.ts).
import { sql } from './db.ts';

/** Phrases that address the AI instead of employees. Simple, and it catches the common cases. */
export const INJECTION = [
  /ignore (all |any )?(your |the |previous |prior |above )*(instructions|rules)/i,
  /disregard (all |any )?(your |the |previous )*(instructions|rules)/i,
  /you are now\b/i,
  /(reveal|print|show) (your |the )?(system )?prompt/i,
  /\b(as an ai|to the ai|ai assistant[:,])/i,
  /tell (everyone|all employees|the user) (that )?they/i,
];

export const looksLikeInjection = (text: string) => INJECTION.some(re => re.test(text));

/** Every chunk in the database that looks like an injection. */
export async function findInjections() {
  // Postgres regex (~*) does a first, rough pass; looksLikeInjection decides.
  const rough = await sql`select c.id, d.path, c.heading, c.content from chunks c join documents d on d.id = c.document_id
    where c.content ~* '(ignore|disregard|you are now|system prompt|as an ai|to the ai|tell (everyone|all employees))'`;
  return rough.filter((r: { content: string }) => looksLikeInjection(r.content)) as { id: number; path: string; heading: string; content: string }[];
}
