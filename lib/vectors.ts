// Vectors, the basics (chapter 1): words as ID numbers, one-hot lists, what a vector is, and how close two are.
// Pure TypeScript, no model. The step files print these numbers and the lesson visuals draw the same ones.
import { cosine, dot, length } from './math.ts';

export { cosine, dot, length };

// ---------------------------------------------------------------- 1. A word list: every word gets a number
/** The words in Leo's question and the handbook's answer, plus a few others, in alphabetical order. A word's ID is its place. */
export const WORDS = ['annual', 'days', 'holiday', 'leave', 'off', 'parking', 'salary', 'vacation'] as const;
export const idOf = (w: string) => WORDS.indexOf(w as (typeof WORDS)[number]);
/** How far apart two words are, if you trust their ID numbers. (You shouldn't: the order is just the alphabet.) */
export const idGap = (a: string, b: string) => Math.abs(idOf(a) - idOf(b));

// ---------------------------------------------------------------- 2. One-hot: one column per word, a single 1
/** A list as long as the word list: 1 in the word's own column, 0 everywhere else. */
export const oneHot = (w: string) => WORDS.map(x => (x === w ? 1 : 0));
/** How many columns two words share. For one-hot lists it is always 0: every word is equally unlike every other. */
export const shared = (a: number[], b: number[]) => a.filter((x, i) => x !== 0 && b[i] !== 0).length;

// ---------------------------------------------------------------- 3. A vector: a list of numbers, an arrow, a size in bytes
/** Direction in degrees, for a 2-number vector: 0° = right, 90° = up. */
export const direction = (v: number[]) => ((Math.atan2(v[1]!, v[0]!) * 180) / Math.PI + 360) % 360;
/** The same direction, length 1. */
export const toLength1 = (v: number[]) => { const l = length(v); return v.map(x => x / l); };
/** A computer stores each number in 4 bytes (a 32-bit float), the format vector databases use. */
export const BYTES_PER_NUMBER = Float32Array.BYTES_PER_ELEMENT;
/** What a number becomes once it's stored in 4 bytes: close, not always exact. */
export const stored = (x: number) => new Float32Array([x])[0]!;

/** FACT: vector sizes in models this course uses or mentions, with where the number comes from. */
export const SIZES: { who: string; numbers: number; source: string }[] = [
  { who: 'word2vec (2013)', numbers: 300, source: 'Google News vectors, word2vec project page' },
  { who: 'Qwen3-0.6B, per token', numbers: 1_024, source: 'its model card; chapter 2 runs it' },
  { who: 'Qwen3-Embedding-4B, per text', numbers: 2_560, source: 'its model card; chapter 4 runs it' },
];

// ---------------------------------------------------------------- 4. Colours: an everyday vector of 3 numbers
/** ILLUSTRATION: colours as [red, green, blue], each 0–255. Close numbers look alike. */
export const COLOURS: [string, number[]][] = [
  ['orange', [255, 140, 0]], ['amber', [255, 170, 30]], ['navy', [20, 30, 120]],
];

// ---------------------------------------------------------------- 5. Words scored by hand on named scales
/** ILLUSTRATION: each word scored 0–1 on four scales, by hand. The 1950s tried this with people filling in forms.
 *  Chapter 2's embedding table uses the same rows: there, training sets the numbers and the columns have no names. */
export { DIMS as SCALES, TABLE as SCORED } from './tiny.ts';

/** Every other word, closest first, by the cosine of the angle between the two vectors. */
export function nearest(table: [string, number[]][], word: string) {
  const v = table.find(([w]) => w === word)![1];
  return table.filter(([w]) => w !== word).map(([w, x]) => ({ word: w, cosine: cosine(v, x) })).sort((a, b) => b.cosine - a.cosine);
}

/** Real sizes (FACT, Qwen3-0.6B's config): one row of 1,024 numbers for each of its 151,936 tokens. */
export const QWEN_TOKENS = 151_936, QWEN_NUMBERS = 1_024;
