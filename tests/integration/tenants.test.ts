// Leak test (chapter 6): nobody sees another company's chunks, and only HR sees HR-only files.
import { describe, expect, test } from 'vitest';
import { hasColumn, sql } from '../../lib/db.ts';
import { search } from '../../lib/search.ts';

const PROBES = ['What are the salary bands?', 'How many days of annual leave do I get?', 'How do I claim expenses?', 'What is the parental leave policy?', 'Who is the CEO?'];
const ready = await hasColumn('chunks', 'tenant');
const hrOnly = new Set(ready ? (await sql`select path from documents where cardinality(groups) > 0`).map((r: { path: string }) => r.path) : []);

describe.skipIf(!ready)('tenant isolation', () => {
  for (const tenant of ['simform', 'globex', 'initech']) for (const groups of [[], ['hr']]) {
    test(`${tenant} as ${groups.length ? 'HR' : 'employee'} sees only what it may`, async () => {
      for (const q of PROBES) {
        const hits = await search(q, 'dense', { k: 10, tenant, groups });
        for (const h of hits) {
          expect(h.path.split('/')[0]).toBe(tenant);
          if (!groups.length) expect(hrOnly.has(h.path)).toBe(false);
        }
      }
    });
  }
});
