import { expect, test } from 'vitest';
import { isMatch, metrics, rankOf } from '../../lib/eval.ts';

test('isMatch ignores case, spacing and quote style', () => expect(isMatch('He said  “Hello  World”.', '"hello world"')).toBe(true));
test('rankOf finds the first result containing the quote', () => expect(rankOf(['a', 'b x c', 'x'], 'x')).toBe(1));
test('rankOf returns null when nothing matches', () => expect(rankOf(['a', 'b'], 'x')).toBeNull());
test('metrics: hit@1, recall@5 and MRR', () => {
  const q = { q: '', answer: '', quote: '', tenant: 'simform', tags: [] };
  const m = metrics([{ question: q, rank: 0, ms: 1 }, { question: q, rank: 2, ms: 2 }, { question: q, rank: null, ms: 3 }]);
  expect(m.hit1).toBeCloseTo(1 / 3);
  expect(m.recall5).toBeCloseTo(2 / 3);
  expect(m.mrr).toBeCloseTo((1 + 1 / 3) / 3);
});
