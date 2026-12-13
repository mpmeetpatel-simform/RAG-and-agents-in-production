// The three ways to compare two vectors (cosine, dot product, Euclidean distance). Chapter 1 teaches all three through real cases,
// basic RAG (chapter 4) shows why search uses cosine; later chapters import them from here.

export const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0);

export const length = (a: number[]) => Math.sqrt(dot(a, a));

/** 1 = same direction (same meaning), 0 = unrelated. */
export const cosine = (a: number[], b: number[]) => dot(a, b) / (length(a) * length(b));

/** Straight-line distance. 0 = identical. */
export const euclidean = (a: number[], b: number[]) => Math.sqrt(a.reduce((sum, x, i) => sum + (x - b[i]!) ** 2, 0));

/** Scale a vector to length 1. After this, dot product and cosine give the same number. */
export const normalize = (a: number[]) => { const l = length(a); return a.map(x => x / l); };
