// Tenant test: nobody sees another company's chunks. (Who may see what inside Simform is chapter 6: lib/access.ts.)
import { describe, expect, test } from 'vitest';
import { hasColumn } from '../../lib/db.ts';
import { search } from '../../lib/search.ts';

const PROBES = ['What are the salary bands?', 'How many days of annual leave do I get?', 'How do I claim expenses?', 'What is the parental leave policy?', 'Who is the CEO?'];
const ready = await hasColumn('chunks', 'tenant');

describe.skipIf(!ready)('tenant isolation', () => {
  for (const tenant of ['simform', 'globex', 'initech']) {
    test(`${tenant} sees only its own files`, async () => {
      for (const q of PROBES) for (const h of await search(q, 'dense', { k: 10, tenant })) expect(h.path.split('/')[0]).toBe(tenant);
    });
  }
});
