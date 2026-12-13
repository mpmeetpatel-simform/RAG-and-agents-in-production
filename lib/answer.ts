// Turn search results into an answer with citations (chapter 4).
import { chat } from './ai.ts';

import { askedBy, buildPrompt, SYSTEM, type Source } from './prompt.ts';
export { buildPrompt, SYSTEM, type Source };

/** `asker`: who is asking (chapter 6, v3). Without it, SimAI doesn't know, like v2. */
export const answer = (question: string, sources: Source[], asker?: { name: string; team: string }) =>
  chat(buildPrompt(question, sources), { system: SYSTEM + (asker ? askedBy(asker) : ''), title: 'Wrote the answer' });

/** LLM as judge (chapter 10): does the answer say the same thing as the expected answer? */
export async function judge(question: string, expected: string, given: string): Promise<boolean> {
  const verdict = await chat(
    `Question: ${question}\nExpected answer: ${expected}\nGiven answer: ${given}\n\nDoes the given answer contain the expected answer's key facts, without contradicting them? Reply with only YES or NO.`,
    { system: 'You grade answers strictly but fairly. Extra correct detail is fine.', title: 'Judged the answer' },
  );
  return /^\s*yes/i.test(verdict);
}
