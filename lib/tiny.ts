// What an LLM does, small enough to read. Pure TypeScript: no model, no server, no network.
// Chapter 2's steps run it with Node, and its visuals run the same code in your browser,
// so every number they show is computed, never typed in by hand.
//
// Some inputs are toy values picked by hand (the vectors below). They're marked ILLUSTRATION.
// The maths applied to them is the real maths.

// ---------------------------------------------------------------- small maths helpers
export const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
export const length = (a: number[]) => Math.sqrt(dot(a, a));
export const cosine = (a: number[], b: number[]) => dot(a, b) / (length(a) * length(b) || 1);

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

// ---------------------------------------------------------------- 1. Text → tokens: byte-pair encoding (BPE)
// The algorithm GPT-2, GPT-4, Llama and Qwen use, simplified in one way: it starts from characters, not bytes.
// Training: start with single characters, then again and again glue the pair that appears most often into a new token.
/** merges: the pairs glued, in order; counts: how often each pair appeared when it was glued; firstPairs: the commonest pairs before any merge. */
export type Bpe = { merges: [string, string][]; counts: number[]; vocab: string[]; firstPairs: [string, string, number][] };
const SEP = '\u0000';

/** Cut text into words first, each with its leading space (" leave"), like GPT-2 does. Merges never cross these cuts. */
export const preSplit = (text: string): string[] => text.match(/ ?[A-Za-z]+| ?\d| ?[^\sA-Za-z\d]+|\s+/g) ?? [];

export function trainBpe(text: string, maxMerges: number): Bpe {
  const wordCounts = new Map<string, number>();
  for (const w of preSplit(text)) wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
  const words = [...wordCounts].map(([w, n]) => ({ parts: [...w], n }));
  const start = new Set<string>();
  for (let c = 32; c < 127; c++) start.add(String.fromCharCode(c)); // every plain keyboard character
  for (const w of words) for (const c of w.parts) start.add(c);
  const vocab = [...start].sort();
  const merges: [string, string][] = [], counts: number[] = [];
  let firstPairs: [string, string, number][] = [];
  for (let m = 0; m < maxMerges; m++) {
    const pairs = new Map<string, number>(); // how often each pair of neighbours appears in the whole text
    for (const w of words) for (let i = 0; i < w.parts.length - 1; i++) {
      const key = w.parts[i] + SEP + w.parts[i + 1];
      pairs.set(key, (pairs.get(key) ?? 0) + w.n);
    }
    if (m === 0) firstPairs = [...pairs].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, n]) => [...k.split(SEP), n] as [string, string, number]);
    let best = '', bestCount = 1; // a pair seen only once isn't worth a token
    for (const [key, n] of pairs) if (n > bestCount) { best = key; bestCount = n; }
    if (!best) break;
    const [a, b] = best.split(SEP) as [string, string];
    merges.push([a, b]); counts.push(bestCount);
    if (!vocab.includes(a + b)) vocab.push(a + b);
    for (const w of words) w.parts = glue(w.parts, a, b);
  }
  return { merges, counts, vocab, firstPairs };
}

function glue(parts: string[], a: string, b: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i < parts.length - 1 && parts[i] === a && parts[i + 1] === b) { out.push(a + b); i++; }
    else out.push(parts[i]!);
  }
  return out;
}

/** The way back: each ID is looked up in the same vocabulary, and the pieces are joined into text. */
export const decode = (bpe: Bpe, ids: number[]) => ids.map(id => bpe.vocab[id] ?? '�').join('');

/** Tokenize with the first `useMerges` merges (all by default): replay them in the order they were learned. */
export function encode(bpe: Bpe, text: string, useMerges = bpe.merges.length): { piece: string; id: number }[] {
  const rank = new Map(bpe.merges.slice(0, useMerges).map(([a, b], i) => [a + SEP + b, i]));
  const ids = new Map(bpe.vocab.map((t, i) => [t, i]));
  const out: { piece: string; id: number }[] = [];
  for (const word of preSplit(text)) {
    let parts = [...word];
    for (;;) { // glue the pair that was learned earliest, until no learned pair is left
      let at = -1, best = Infinity;
      for (let i = 0; i < parts.length - 1; i++) {
        const r = rank.get(parts[i] + SEP + parts[i + 1]);
        if (r !== undefined && r < best) { best = r; at = i; }
      }
      if (at < 0) break;
      parts = [...parts.slice(0, at), parts[at]! + parts[at + 1]!, ...parts.slice(at + 2)];
    }
    for (const p of parts) out.push({ piece: p, id: ids.get(p) ?? -1 }); // -1: a character it never saw (real tokenizers start from bytes, so they have none)
  }
  return out;
}

// ---------------------------------------------------------------- 2. The next word: a chance for every candidate, then a pick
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

// ---------------------------------------------------------------- 3. Each word looks at its sentence: “leave” finds its meaning
// ILLUSTRATION: 2-number vectors (columns: “time off”, “going somewhere”) and how much “leave” looks at each word, picked by hand.
// The mixing is the real idea: the new vector is every word's vector, times how much “leave” looks at it, added up.
// A real model learns how much to look, in every one of its layers (Qwen3-0.6B: 28), with 1,024 numbers per token.
export const LEAVE_ALONE = [0.7, 0.7];
export const LEAVE_REFS: [string, number[]][] = [['time off', [0.95, 0.15]], ['going home', [0.15, 0.95]]];
/** Each word: [text, its vector, how much “leave” looks at it]. */
export const LEAVE_SENTENCES: [string, number[], number][][] = [
  [['How', [0.1, 0.1], 0.05], ['much', [0.9, 0.1], 0.3], ['leave', LEAVE_ALONE, 0.25], ['do', [0.1, 0.2], 0.05], ['I', [0.2, 0.2], 0.05], ['have', [0.8, 0.2], 0.25], ['?', [0, 0], 0.05]],
  [['Can', [0.1, 0.2], 0.05], ['I', [0.2, 0.2], 0.05], ['leave', LEAVE_ALONE, 0.25], ['early', [0.15, 0.9], 0.35], ['on', [0.1, 0.2], 0.05], ['Friday', [0.3, 0.8], 0.2], ['?', [0, 0], 0.05]],
];
/** “leave” after looking at its sentence. Words in `ignore` (by position) are crossed out: the rest share the attention. */
export function leaveInContext(s: number, ignore: Set<number> = new Set()) {
  const kept = LEAVE_SENTENCES[s]!.filter((_, i) => !ignore.has(i));
  const total = kept.reduce((t, [, , w]) => t + w, 0);
  return kept.reduce((sum, [, v, w]) => sum.map((x, i) => x + (w / total) * v[i]!), [0, 0]);
}
/** Where a vector sits between the two meanings: 0 = time off, 1 = going home (by its direction). */
export function leaning(v: number[]) {
  const ang = (u: number[]) => Math.atan2(u[1]!, u[0]!);
  const [a, b] = LEAVE_REFS.map(([, u]) => ang(u)) as [number, number];
  return Math.max(0, Math.min(1, (ang(v) - a) / (b - a)));
}

// ---------------------------------------------------------------- 5. A language model you can train in a second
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
