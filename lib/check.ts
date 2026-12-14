// Chapter 7: the check before an answer is sent. The code reads the answer, not the LLM.
// No imports, so the browser runs exactly this code too (the lesson's visuals).
//
// What came back from the tools during the run is all an answer may rest on:
//   1. A tool failed and nothing came back  → no answer can be right: send the fixed reply.
//   2. Every [n] must be a page a search returned.
//   3. Every link must be one a tool returned.

/** What the tools brought back during one run. */
export type Got = { failed: number; pages: number[]; links: string[] };
export const nothing = (): Got => ({ failed: 0, pages: [], links: [] });
/** A tool failed and nothing at all came back: no answer can rest on anything. */
export const nothingCameBack = (got: Got) => got.failed > 0 && !got.pages.length && !got.links.length;

export const citations = (answer: string) => [...new Set([...answer.matchAll(/\[(\d+)\]/g)].map(m => Number(m[1])))];
export const linksIn = (answer: string) => [...new Set([...answer.matchAll(/https?:\/\/[^\s)\]>"']+/g)].map(m => m[0].replace(/[.,;:]+$/, '')))];

/** The same page, written two ways: no #part, no trailing slash, no www. */
const plain = (url: string) => url.replace(/#.*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/, '').toLowerCase();

/** Every problem with this answer. None = it may be sent. */
export function check(answer: string, got: Got): string[] {
  const problems: string[] = [];
  if (nothingCameBack(got)) problems.push(`a tool failed ${got.failed === 1 ? 'once' : `${got.failed} times`} and nothing came back`);
  for (const n of citations(answer)) if (!got.pages.includes(n)) problems.push(`[${n}] is not a page any search returned`);
  for (const url of linksIn(answer)) if (!got.links.some(l => plain(l) === plain(url))) problems.push(`${url} was never found or opened`);
  return problems;
}

/** What is sent instead, written by the code. */
export const FIXED = {
  down: (what: string) => `I can't search ${what} right now, so I can't check this. Please try again in a few minutes.`,
  unchecked: "I couldn't check my answer against what I found, so I won't send it. Please ask again.",
};

/** Write down what one tool result brought back: numbered pages ({ n }) and links ({ url }), at any depth. */
export function collect(got: Got, shown: unknown) {
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (typeof o.n === 'number' && !got.pages.includes(o.n)) got.pages.push(o.n);
    if (typeof o.url === 'string' && !got.links.includes(o.url)) got.links.push(o.url);
  };
  walk(shown);
}
