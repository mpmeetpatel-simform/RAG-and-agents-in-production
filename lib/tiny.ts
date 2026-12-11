// What happens inside an LLM, small enough to read. Pure TypeScript: no model, no server, no network.
// Chapter 2's steps run it with Node, and its visuals run the same code in your browser,
// so every number they show is computed, never typed in by hand.
//
// Some inputs are toy values picked by hand (the vectors below). They're marked ILLUSTRATION.
// The maths applied to them is the real maths.

// ---------------------------------------------------------------- small maths helpers
export const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
export const length = (a: number[]) => Math.sqrt(dot(a, a));
export const cosine = (a: number[], b: number[]) => dot(a, b) / (length(a) * length(b) || 1);

/** Scores → probabilities that add up to 1. A low temperature sharpens them, a high one flattens them. */
export function softmax(scores: number[], temperature = 1): number[] {
  const t = Math.max(temperature, 1e-6);
  const scaled = scores.map(s => s / t);
  const top = Math.max(...scaled); // subtracting the largest keeps exp() from overflowing; it doesn't change the result
  const exps = scaled.map(s => Math.exp(s - top));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map(e => e / sum);
}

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

// ---------------------------------------------------------------- 2. Token → vector: the embedding table
// ILLUSTRATION. A real table has one row per token in the vocabulary (Qwen3-0.6B: 151,936 rows of 1,024 numbers).
// These rows have 4 numbers, and the 4 columns get names only so you can read them. A real model's columns have no names:
// training sets the numbers, and meaning ends up spread across all of them.
export const DIMS = ['time off', 'amount of time', 'money', 'places'] as const;
export const TABLE: [string, number[]][] = [
  [' leave', [0.9, 0.2, 0.1, 0.0]],
  [' holiday', [0.8, 0.2, 0.0, 0.1]],
  [' vacation', [0.85, 0.15, 0.05, 0.1]],
  [' days', [0.3, 0.9, 0.0, 0.0]],
  [' weeks', [0.25, 0.95, 0.0, 0.0]],
  [' salary', [0.0, 0.1, 0.95, 0.0]],
  [' pay', [0.1, 0.1, 0.9, 0.0]],
  [' Paris', [0.0, 0.0, 0.0, 1.0]],
  [' France', [0.05, 0.0, 0.0, 0.95]],
  [' parking', [0.0, 0.0, 0.2, 0.7]],
];

// ---------------------------------------------------------------- 3. Attention: each token looks back at the earlier ones
// ILLUSTRATION: tiny 2-number query and key vectors, picked by hand (columns: "is a person", "is an amount").
// The real model learns them, with 128 numbers per attention head and 16 heads in each of its 28 layers (Qwen3-0.6B).
export const SENTENCE = ['Leo', ' asked', ' HR', ' how', ' many', ' days', ' he', ' gets'];
const QUERY = [[0.5, 0], [1, 0], [0.5, 0], [0, 0.5], [0, 1], [0, 1.5], [2, 0], [1, 1.5]];
const KEY = [[2, 0], [0.2, 0], [1.2, 0], [0, 0.6], [0, 1.2], [0.1, 2], [0.8, 0], [0.2, 0.4]];

/** How much token `i` looks at each token up to and including itself: dot(query, key) / √size, then softmax. */
export function attention(i: number) {
  const scores = KEY.slice(0, i + 1).map(k => dot(QUERY[i]!, k) / Math.sqrt(k.length));
  return { query: QUERY[i]!, keys: KEY.slice(0, i + 1), scores, weights: softmax(scores) };
}

// ---------------------------------------------------------------- 3b. Attention fixes "leave": one word, two sentences
// ILLUSTRATION: 2-number vectors (columns: "time off", "going somewhere") and attention amounts, picked by hand.
// The mixing is the real maths: the new vector is the weighted average of every token's vector, weights adding up to 1.
export const LEAVE_ALONE = [0.7, 0.7];
export const LEAVE_REFS: [string, number[]][] = [['vacation', [0.95, 0.15]], ['go home', [0.15, 0.95]]];
/** Each token: [text, its vector, how much "leave" pays attention to it]. */
export const LEAVE_SENTENCES: [string, number[], number][][] = [
  [['How', [0.1, 0.1], 0.05], ['much', [0.9, 0.1], 0.3], ['leave', LEAVE_ALONE, 0.25], ['do', [0.1, 0.2], 0.05], ['I', [0.2, 0.2], 0.05], ['have', [0.8, 0.2], 0.25], ['?', [0, 0], 0.05]],
  [['Can', [0.1, 0.2], 0.05], ['I', [0.2, 0.2], 0.05], ['leave', LEAVE_ALONE, 0.25], ['early', [0.15, 0.9], 0.35], ['on', [0.1, 0.2], 0.05], ['Friday', [0.3, 0.8], 0.2], ['?', [0, 0], 0.05]],
];
/** "leave" after attention: every token's vector, times how much "leave" looks at it, added up. */
export const leaveInContext = (s: number) => LEAVE_SENTENCES[s]!.reduce((sum, [, v, w]) => sum.map((x, i) => x + w * v[i]!), [0, 0]);

// ---------------------------------------------------------------- 4. A score for every token in the vocabulary
/** The last token's final vector, compared with every row of the table: one dot product per token, then softmax.
 *  In Qwen3-0.6B this really is the same table as step 2 (its config says tie_word_embeddings: true). */
export function scoreEveryToken(finalVector: number[], temperature = 1) {
  const scores = TABLE.map(([, row]) => dot(finalVector, row));
  const probs = softmax(scores, temperature);
  return TABLE.map(([token], i) => ({ token, score: scores[i]!, p: probs[i]! })).sort((a, b) => b.p - a.p);
}
/** ILLUSTRATION: the vector the model might end with after reading “Full-time staff get 25 days of annual”. */
export const AFTER_ANNUAL = [5.7, 2.1, 0.6, 0.0];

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
