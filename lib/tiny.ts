// What an LLM does, small enough to read. Pure TypeScript: no model, no server, no network.
// Chapter 2's steps run it with Node, and its visuals run the same code in your browser,
// so every number they show is computed, never typed in by hand.
// Toy values picked by hand are marked ILLUSTRATION.

/** A random number generator that gives the same numbers every run, so outputs can be checked. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Pick an index at random, weighted by its probability (like spinning a wheel with slices of those sizes). */
export function sample(probs: number[], random: () => number): number {
  let r = random();
  for (let i = 0; i < probs.length; i++) { r -= probs[i]!; if (r <= 0) return i; }
  return probs.length - 1;
}

// ---------------------------------------------------------------- 1. The next word: a chance for every candidate, then a pick
// ILLUSTRATION: what may come next, with chances picked by hand, so you can play “be the LLM”. To keep it small, the
// options here depend only on the last word. A real model weighs the whole text so far, and scores every token it knows.
export const START = '<answer>';
export const NEXT: Record<string, [string, number][]> = {
  [START]: [['You', 0.55], ['Staff', 0.3], ['Simform', 0.15]],
  You: [['get', 0.7], ['have', 0.3]],
  Staff: [['get', 0.8], ['have', 0.2]],
  Simform: [['gives', 0.9], ['offers', 0.1]],
  get: [['25', 0.6], ['20', 0.4]], have: [['25', 0.55], ['20', 0.45]], gives: [['25', 0.65], ['20', 0.35]], offers: [['25', 0.6], ['20', 0.4]],
  25: [['days', 0.9], ['weeks', 0.1]], 20: [['days', 0.9], ['weeks', 0.1]],
  days: [['of', 0.7], ['off', 0.3]], weeks: [['of', 1]],
  of: [['annual', 0.6], ['paid', 0.4]], off: [['a', 0.8], ['each', 0.2]],
  annual: [['leave', 1]], paid: [['leave', 1]],
  leave: [['a', 0.7], ['each', 0.3]], a: [['year', 1]], each: [['year', 1]], year: [['.', 1]],
};
/** The candidates for the next word, likeliest first. Empty when the answer is finished. */
export const nextOptions = (written: string[]) => (NEXT[written.at(-1) ?? START] ?? []).map(([word, p]) => ({ word, p }));
/** Let it write: pick each next word at random, likelier words more often, until the full stop. */
export function writeAnswer(random: () => number, written: string[] = []): string[] {
  const out = [...written];
  for (let o = nextOptions(out); o.length; o = nextOptions(out)) out.push(o[sample(o.map(x => x.p), random)]!.word);
  return out;
}
export const joinWords = (w: string[]) => w.join(' ').replace(/ \./g, '.');

// ---------------------------------------------------------------- 2. A language model you can train in a second
// It predicts the next word from the 2 words before it, by counting what came next in its training text.
// Its whole "brain" is that table of counts. A real LLM looks at thousands of tokens and learns billions of numbers
// instead of counting, but it's trained for the same job: given the text so far, which token comes next?
export type Ngram = Map<string, Map<string, number>>;
export const words = (text: string) => text.toLowerCase().match(/[\w€'-]+|[.,:?]/g) ?? [];

export function trainNgram(sentences: string[]): Ngram {
  const model: Ngram = new Map();
  const add = (ctx: string, next: string) => { const m = model.get(ctx) ?? new Map(); m.set(next, (m.get(next) ?? 0) + 1); model.set(ctx, m); };
  for (const s of sentences) {
    const w = ['<s>', ...words(s)];
    for (let i = 1; i < w.length; i++) { add(w.slice(Math.max(0, i - 2), i).join(' '), w[i]!); add(w[i - 1]!, w[i]!); }
  }
  return model;
}

/** The next-word options after `text`: from the last 2 words if it has seen them, else from the last word alone. */
export function nextWords(model: Ngram, text: string): { context: string; options: { word: string; p: number; n: number }[] } {
  const w = ['<s>', ...words(text)];
  for (const ctx of [w.slice(-2).join(' '), w.at(-1)!]) {
    const seen = model.get(ctx);
    if (!seen) continue;
    const total = [...seen.values()].reduce((a, b) => a + b, 0);
    return { context: ctx, options: [...seen].map(([word, n]) => ({ word, n, p: n / total })).sort((a, b) => b.n - a.n) };
  }
  return { context: w.at(-1)!, options: [] };
}

/** Write up to `max` words: take the likeliest next word, add it, ask again. Stops at a full stop. */
export function generate(model: Ngram, prompt: string, max = 12): string[] {
  const out: string[] = [];
  for (let i = 0; i < max; i++) {
    const best = nextWords(model, `${prompt} ${out.join(' ')}`).options[0];
    if (!best) break;
    out.push(best.word);
    if (best.word === '.') break;
  }
  return out;
}

/** ILLUSTRATION: the tiny model's whole "internet". Northfield, Bluewater and Redstone are made up. Simform is never mentioned. */
export const TINY_WEB = [
  'The capital of France is Paris.',
  'Paris is the capital of France and its largest city.',
  'The capital of Italy is Rome.',
  'The capital of Spain is Madrid.',
  'The capital of France is Paris, a city on the Seine.',
  'At Northfield, full-time staff get 20 days of annual leave a year.',
  'At Bluewater, full-time staff get 20 days of annual leave a year.',
  'At Redstone, full-time staff get 30 days of annual leave a year.',
  'Most companies say full-time staff get 20 days of annual leave.',
  'Part-time staff get leave in proportion to their hours.',
  'At Northfield, the primary caregiver gets 12 weeks of parental leave.',
  'At Bluewater, the primary caregiver gets 16 weeks of parental leave.',
  'At Redstone, the primary caregiver gets 12 weeks of parental leave.',
  'Tell your manager before you take leave.',
  'Salaries are paid at the end of each month.',
  'The office is closed on public holidays.',
];
