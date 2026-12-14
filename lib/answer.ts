// Turn search results into an answer with citations (chapter 3).
import { chat } from './ai.ts';
import { askedBy, buildPrompt, SYSTEM, type Source } from './prompt.ts';
export { buildPrompt, SYSTEM, type Source };

/** `asker`: who is asking (chapter 5, v3). Without it, SimAI doesn't know, like v2. */
export const answer = (question: string, sources: Source[], asker?: { name: string; team: string }) =>
  chat(buildPrompt(question, sources), { system: SYSTEM + (asker ? askedBy(asker) : ''), title: 'Wrote the answer' });
