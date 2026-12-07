import { expect, test } from 'bun:test';
import { byHeadings, bySentences, fixedSize, tokens } from '../../lib/chunk.ts';
import type { Parsed } from '../../lib/parse.ts';

const doc: Parsed = {
  path: 'x.md', title: 'Leave',
  blocks: [
    { text: 'Full-time staff get 25 days. Part-time staff get leave in proportion.', heading: ['Leave', 'Annual leave'] },
    { text: 'Tell your manager before 10:00. You can self-certify for 3 days.', heading: ['Leave', 'Sick leave'] },
  ],
};

test('byHeadings makes one chunk per section and keeps the heading path', () => {
  const chunks = byHeadings(doc);
  expect(chunks.map(c => c.heading)).toEqual(['Leave › Annual leave', 'Leave › Sick leave']);
});
test('byHeadings splits a section that is too big, keeping its heading', () => {
  const big: Parsed = { ...doc, blocks: [{ text: 'A sentence that is long enough. '.repeat(100), heading: ['Leave', 'Big'] }] };
  const chunks = byHeadings(big, 100);
  expect(chunks.length).toBeGreaterThan(1);
  expect(chunks.every(c => c.heading === 'Leave › Big' && tokens(c.text) <= 110)).toBe(true);
});
test('bySentences never cuts a sentence', () => {
  for (const c of bySentences(doc, 20)) expect(c.text.trim()).toMatch(/[.!?]$/);
});
test('fixedSize keeps every word, with overlap', () => {
  const words = doc.blocks.flatMap(b => b.text.split(' '));
  const chunks = fixedSize(doc, 10, 4);
  for (const w of words) expect(chunks.some(c => c.text.includes(w))).toBe(true);
});
