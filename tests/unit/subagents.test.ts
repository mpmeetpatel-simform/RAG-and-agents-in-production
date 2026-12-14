// Chapter 7's answer key matches its files: every page Arjun's answer needs is a real chunk,
// and the people listed as off are exactly the ones whose leave falls in 15–19 June.
import { expect, test } from 'vitest';
import { join } from 'node:path';
import { chunk } from '../../lib/chunk.ts';
import { DOCS } from '../../lib/ingest.ts';
import { parseFile } from '../../lib/parse.ts';
import { covers, NEEDED, OFF } from '../../lib/subagents.ts';

const chunksOf = async (path: string) => chunk(await parseFile(join(DOCS, path))).map(c => ({ path, heading: c.heading, text: c.text }));
const all = (await Promise.all(['engineering/leads.md', 'departments/who-leads-what.md', 'peoplehub/approved-leave-2026.md'].map(chunksOf))).flat();

test('every page the answer needs is one chunk', () => {
  const found = new Set(all.flatMap(covers));
  expect(NEEDED.filter(n => !found.has(n.label)).map(n => n.label)).toEqual([]);
});

test('the people listed as off are the ones on leave next week', () => {
  const nextWeek = all.filter(c => c.path.startsWith('peoplehub/') && /\b1[5-9] June 2026|Monday 15 June/.test(c.text)).map(c => c.heading.split(' › ').at(-1));
  expect(nextWeek.sort()).toEqual(OFF.flatMap(d => d.people).sort());
});
