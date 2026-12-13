// Vectors (chapter 1): how computers compare things. Give every thing the same few scores (a list of numbers: a vector),
// then compare the lists. Three ways to compare, each right for a different job:
//   dot product → Person A strongly likes something: the more, the better (scoring)
//   cosine      → Person B looks for something similar: same pattern, any size (comparing direction; SimAI too)
//   distance    → Person C wants exactly this: nearest to the target (measuring closeness)
// Pure TypeScript, no model. The step files print these numbers and the lesson visuals draw the same ones.
// Every score here is an ILLUSTRATION picked by hand; every comparison of them is computed.
import { cosine, dot, euclidean, length } from './math.ts';

export { cosine, dot, length };
/** Straight-line distance between two lists of numbers. 0 = the same spot. */
export const distance = euclidean;

export type Measure = 'dot' | 'cosine' | 'distance';
export const MEASURES: Measure[] = ['dot', 'cosine', 'distance'];
export const MEASURE_NAME: Record<Measure, string> = { dot: 'Dot product', cosine: 'Cosine', distance: 'Distance' };
/** What each measure asks, in one line. */
export const MEASURE_ASKS: Record<Measure, string> = {
  dot: 'how strong a match? (bigger wins)',
  cosine: 'same pattern? (1 = same, size ignored)',
  distance: 'how close to what I want? (smaller wins)',
};

export type Item = { name: string; v: number[] };
export const score = (by: Measure, a: number[], b: number[]) => by === 'dot' ? dot(a, b) : by === 'cosine' ? cosine(a, b) : distance(a, b);

/** Every item against `ask`, best first: highest dot product or cosine, smallest distance. */
export function rank<T extends Item>(ask: number[], items: T[], by: Measure) {
  return items.map(it => ({ ...it, score: score(by, ask, it.v) })).sort((a, b) => by === 'distance' ? a.score - b.score : b.score - a.score);
}
/** The winner, or a tie when the top two score the same (cosine can't tell a big and a small thing of the same mix apart). */
export function pick<T extends Item>(ask: number[], items: T[], by: Measure) {
  const [a, b] = rank(ask, items, by);
  const tie = !!b && Math.abs(a!.score - b.score) <= 1e-9 * Math.max(1, Math.abs(a!.score));
  return { best: a!, tie: tie ? b! : null };
}

// ---------------------------------------------------------------- 1–3. The laptop shop: three shoppers, three ways to compare
/** ILLUSTRATION: every laptop is scored 0 to 10 on three things. Three people walk in, each wanting something different,
 *  and each one needs a different measure. Possible ways to design a recommender, not a claim about what any shop runs. */
export const LAPTOP_AXES = ['Gaming performance', 'Battery life', 'Lightweight'] as const;
export const LAPTOP_SHORT = ['gaming', 'battery', 'light'] as const;
/** What Person A loves, and what Person C asks for exactly: gaming 10, battery 8, lightweight 2. */
export const YOU = [10, 8, 2];

export const GAMER_PRO: Item = { name: 'Gamer Pro', v: [10, 8, 2] };
/** Gamer Pro at `size` (half, by default): the same pattern, less of everything. */
export const gamerLite = (size = 0.5): Item => ({ name: 'Gamer Lite', v: GAMER_PRO.v.map(x => +(x * size).toFixed(2)) });
export const ALL_ROUNDER: Item = { name: 'All-rounder', v: [9, 7, 2] };
export const MAXED_OUT: Item = { name: 'Maxed-out', v: [10, 10, 10] };
export const TRAVEL_SLIM: Item = { name: 'Travel slim', v: [2, 3, 9] };
/** The whole shop. */
export const SHOP: Item[] = [GAMER_PRO, gamerLite(), ALL_ROUNDER, MAXED_OUT, TRAVEL_SLIM];

export type Person = { id: 'A' | 'B' | 'C'; wants: string; short: string; measure: Measure; question: string; contrast: Measure };
export const PEOPLE: Person[] = [
  { id: 'A', short: 'strongly likes something', wants: 'I love gaming. The more power, the better.', measure: 'dot',
    question: 'Which product gets the strongest matching score?', contrast: 'cosine' },
  { id: 'B', short: 'looks for something similar', wants: 'I like the Gamer Pro. Show me laptops like it.', measure: 'cosine',
    question: 'Which products have similar feature patterns?', contrast: 'dot' },
  { id: 'C', short: 'wants exactly this', wants: 'I need exactly gaming 10, battery 8, lightweight 2.', measure: 'distance',
    question: 'Which product is numerically closest to what I want?', contrast: 'dot' },
];
/** Person A: [10, 8, 2], the more the better → dot product. Gamer Pro 168, Gamer Lite 84. */
export const SHELF_A: Item[] = [GAMER_PRO, gamerLite(), TRAVEL_SLIM];
/** Person B: looking at the Gamer Pro, wants one like it → cosine. Gamer Lite 1.000, however small. */
export const shelfB = (liteSize = 0.5): Item[] => [gamerLite(liteSize), MAXED_OUT, TRAVEL_SLIM];
/** Person C: wants exactly [10, 8, 2] → distance. Gamer Pro 0, All-rounder 1.41, Travel slim 11.75. */
export const SHELF_C: Item[] = [GAMER_PRO, ALL_ROUNDER, MAXED_OUT, TRAVEL_SLIM];
/** Each feature's share of the whole laptop, in %: the pattern cosine compares. */
export const mix = (v: number[]) => { const t = v.reduce((a, b) => a + b, 0) || 1; return v.map(x => Math.round((100 * x) / t)); };

// ---------------------------------------------------------------- 4. Words as numbers
/** ILLUSTRATION: each word scored by hand on two questions. Real models learn their numbers from text, and none has a name. */
export const WORD_AXES = ['about time off', 'about money'] as const;
export const WORDS: Item[] = [
  { name: 'vacation', v: [0.95, 0.2] },
  { name: 'leave', v: [0.75, 0.18] },
  { name: 'holiday', v: [0.5, 0.05] },
  { name: 'day off', v: [0.8, 0.1] },
  { name: 'salary', v: [0.15, 0.9] },
  { name: 'pay', v: [0.3, 0.7] },
  { name: 'bonus', v: [0.2, 0.55] },
];
export const word = (w: string) => WORDS.find(x => x.name === w)!;
/** Every other word, closest meaning first, by cosine. */
export const nearest = (w: string) => rank(word(w).v, WORDS.filter(x => x.name !== w), 'cosine');

// ---------------------------------------------------------------- 5. SimAI: a short question against long pages → cosine
/** ILLUSTRATION: Leo's question and two handbook pages, on the same two scores. A longer page has bigger numbers:
 *  it says the same thing more times. Its mix stays the same. */
export const QUESTION: Item = { name: 'Leo: “How many vacation days do I get?”', v: [0.9, 0.2] };
const LEAVE_MIX = [0.9, 0.25], PAY_MIX = [0.25, 0.9];
export const pages = (leaveLines = 3, payLines = 1): Item[] => [
  { name: 'Annual leave policy', v: LEAVE_MIX.map(x => x * leaveLines) },
  { name: 'Payroll FAQ', v: PAY_MIX.map(x => x * payLines) },
];

// ---------------------------------------------------------------- Which one, when?
/** The right measure for SimAI's case. */
export const RIGHT = { simai: 'cosine' } as const satisfies Record<string, Measure>;
/** ILLUSTRATION: everyday jobs, to practise the rule. */
export const QUIZ: { job: string; answer: Measure; why: string }[] = [
  { job: 'Find the taxi closest to you', answer: 'distance', why: 'Only where it is matters.' },
  { job: 'Find songs that sound like this one, famous or not', answer: 'cosine', why: 'The mix of sound counts, not how many plays.' },
  { job: 'Rank products for a shopper: more good reviews = more trust', answer: 'dot', why: 'More evidence should score higher.' },
  { job: 'Find shoppers with tastes like yours, big spenders or small', answer: 'cosine', why: 'The mix of what they buy counts, not how much they spend.' },
  { job: 'Find the hotel room nearest to your exact budget and size', answer: 'distance', why: 'You gave an exact target: how close counts.' },
];

/** FACT: Qwen3-0.6B (chapter 2) gives every token a vector of 1,024 numbers (its published config). */
export const REAL_SIZE = 1_024;
