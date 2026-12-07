import { expect, test } from 'bun:test';
import { cosine, dot, length, normalize } from '../../lib/math.ts';

test('cosine of a vector with itself is 1', () => expect(cosine([1, 2, 3], [1, 2, 3])).toBeCloseTo(1));
test('cosine of opposite vectors is -1', () => expect(cosine([1, 0], [-1, 0])).toBeCloseTo(-1));
test('cosine of perpendicular vectors is 0', () => expect(cosine([1, 0], [0, 5])).toBeCloseTo(0));
test('cosine ignores length', () => expect(cosine([1, 1], [10, 10])).toBeCloseTo(1));
test('normalize gives length 1', () => expect(length(normalize([3, 4]))).toBeCloseTo(1));
test('dot product', () => expect(dot([1, 2, 3], [4, 5, 6])).toBe(32));
