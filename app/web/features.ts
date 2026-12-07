// Which chapter introduces which part of the app (0 = chapter 1). Nothing appears before its chapter.
export const UNLOCK = { results: 3, documents: 3, postgres: 3, playground: 3, redis: 4, versions: 4, tenant: 5, latency: 7, hybrid: 8, rerank: 8, rewrite: 8, production: 9, agentic: 10 } as const;
export type Feature = keyof typeof UNLOCK;
export const NEW_FEATURE: Partial<Record<Feature, string>> = {
  playground: 'The playground. Ask Acme\'s documents a question; every answer shows its sources.',
  latency: 'Timing. Each step now shows how long it took.',
  tenant: 'Company and user. Switch to Globex or Initech, or act as HR, to check nobody sees what they shouldn\'t.',
  hybrid: 'Hybrid mode. Searches by meaning and by exact words, then merges the two lists.',
  rerank: 'Rerank mode. After search, a second model reads each chunk with the question and reorders them.',
  rewrite: 'Follow-ups. A short follow-up like “and for part-timers?” is rewritten into a full question before search.',
  agentic: 'Agent mode. The LLM searches and queries spreadsheets in several steps before it answers.',
  production: 'Production. Every question is traced (see the traces table), and each user may ask 20 questions a minute.',
};

/** A chapter as people see it: index 0 is chapter 01. */
export const pad = (n: number) => String(n + 1).padStart(2, '0');


// What each chapter's Try it is for. `defaults` fill the composer when the chapter opens;
// each example sets what it needs (mode, company, role), then asks. `look` says what to point at.
// Every example was run against the real app: the answers and sources match.
type Mode = 'dense' | 'hybrid' | 'rerank' | 'agentic';
export type Example = { steps: string[]; set?: { mode?: Mode; tenant?: string; asHr?: boolean }; look: string };
export type TryGuide = { shows: string; defaults: { mode: Mode; tenant: string; asHr: boolean; k: number }; examples: Example[] };
const base = { tenant: 'acme', asHr: false, k: 5 };
const VAC = 'How many vacation days do I get per year?';
const LEAVE = 'How many weeks of parental leave does the primary caregiver get?';
export const TRY: Record<number, TryGuide> = {
  3: { shows: 'Answers with numbered sources. The model reads 5 chunks and cites them.', defaults: { ...base, mode: 'dense' }, examples: [
    { steps: [VAC], look: 'A short answer with [1] chips. Click one to open the source file.' },
    { steps: ['How is overtime paid?'], look: 'The answer comes from overtime-policy.pdf, a scanned PDF read earlier in this chapter.' },
    { steps: ["What is the CEO's favourite colour?"], look: 'No document says it, so the answer is “I don’t know based on the documents”.' },
  ] },
  4: { shows: 'Nothing new in the chat: this chapter changes how files get in (a queue, stations, versions). Check answers still work, and that a changed policy gives the new answer.', defaults: { ...base, mode: 'dense' }, examples: [
    { steps: ['What is the training budget?'], look: '€1,500 a year, from a file the pipeline ingested.' },
    { steps: [LEAVE], look: '20 weeks from 1 March 2026. Sources show “current”. If it still says 12, run steps 15 and 16 first.' },
  ] },
  5: { shows: 'Company and role. Every search is filtered by who is asking.', defaults: { ...base, mode: 'dense' }, examples: [
    { steps: ['What is the salary range for level G2?'], set: { tenant: 'globex', asHr: false }, look: '“I don’t know”. The salary file is HR-only, so search never sees it.' },
    { steps: ['What is the salary range for level G2?'], set: { tenant: 'globex', asHr: true }, look: '€52,000–€70,000, from salary-bands.xlsx.' },
    { steps: ['Can Initech employees work from home?'], set: { tenant: 'initech', asHr: false }, look: 'Yes, fully remote, from Initech’s own handbook. No Acme file in the sources.' },
  ] },
  6: { shows: 'The same chat, now asking one SQL query that mixes meaning, company, role and version. Open behind the scenes to see it.', defaults: { ...base, mode: 'dense' }, examples: [
    { steps: [VAC], look: 'Open “behind the scenes”: one search, filtered to Acme and to the current version of each file.' },
  ] },
  7: { shows: 'Speed. Every step shows how long it took; search uses an HNSW index.', defaults: { ...base, mode: 'dense' }, examples: [
    { steps: [VAC], look: 'Open “behind the scenes”: a time on each step. Ask it twice and compare.' },
  ] },
  8: { shows: 'Hybrid and rerank modes, better chunks and follow-ups. Switch modes and compare.', defaults: { ...base, mode: 'rerank' }, examples: [
    { steps: ['How do I fix error E-4471?'], set: { mode: 'dense' }, look: 'Look-alike codes (E-4764, E-4457…) fill the list; E-4471 is only second.' },
    { steps: ['How do I fix error E-4471?'], set: { mode: 'hybrid' }, look: 'e-4471.md is first, found by its exact words.' },
    { steps: [VAC], set: { mode: 'hybrid' }, look: 'Meaning still works: “vacation” finds “annual leave”.' },
    { steps: ['What is the hotel limit in London?'], set: { mode: 'hybrid' }, look: 'expense-policy.docx first, then error-code articles fill places 2–5.' },
    { steps: ['What is the hotel limit in London?'], set: { mode: 'rerank' }, look: 'Same first place, but places 2–5 are reordered by a model that read them.' },
    { steps: ["When is the legal team's weekly meeting?"], look: 'legal.md is first. Eight team pages say “the weekly meeting is…”; the heading tells them apart.' },
    { steps: [VAC, 'and for part-timers?'], look: 'Ask in order. The second shows a “Rewrote” step: “How many vacation days per year do part-time employees get?”' },
  ] },
  9: { shows: 'Production: every question is traced, and each user may ask 20 a minute. Cache and the injection scan are in Steps.', defaults: { ...base, mode: 'rerank' }, examples: [
    { steps: [LEAVE], look: 'Same answer as before; behind the scenes a trace was saved. Step 02 reads it back.' },
    { steps: ['What share of health insurance does Acme pay?'], look: '80%, from a table in benefits-overview.xlsx. This question is in the answer key.' },
    { steps: ['Who is the head of HR?'], look: 'Priya Shah. Another answer-key question.' },
  ] },
  10: { shows: 'Agent mode: the model searches and queries spreadsheets in several steps.', defaults: { ...base, mode: 'agentic' }, examples: [
    { steps: ['The department with the most sick days per person in Q1: who leads it, and when is its weekly team meeting?'], set: { mode: 'rerank' }, look: 'One search fails: it finds the sick-days sheet but not Support’s team page, so the answer is “I don’t know”. That is correct, and the point of this chapter.' },
    { steps: ['The department with the most sick days per person in Q1: who leads it, and when is its weekly team meeting?'], set: { mode: 'agentic' }, look: 'Agent: a SQL query on the sick-days sheet finds Support, then searches find its lead and meeting. Leo Costa, Tuesday 09:00.' },
    { steps: [VAC], set: { mode: 'rerank' }, look: 'A simple question needs no plan: one search, same answer, quicker. The agent is for hard ones.' },
  ] },
};
