// The leak
// A Globex employee asks about salary bands. Without filters, Simform's HR-only spreadsheet comes back. Then with filters.
import { denseSearch } from '../../lib/search.ts';
import { hasColumn } from '../../lib/db.ts';

if (!(await hasColumn('chunks', 'tenant'))) { console.log('Run step 01 first.'); process.exit(1); }
const question = 'What are the salary bands for a senior engineer?';
const show = (label: string, hits: { path: string; heading: string }[]) =>
  console.log(`\n${label}\n${hits.map(h => `  ${h.path.split('/')[0] === 'globex' ? '  ' : '⚠ '}${h.path}  ›  ${h.heading.slice(0, 50)}`).join('\n') || '  (nothing)'}`);

console.log(`Globex employee asks: “${question}”`);
show('No filter (what we had until now):', await denseSearch(question, { k: 5 }));
show('Filtered to Globex, as an employee (not HR):', await denseSearch(question, { k: 5, tenant: 'globex', groups: [] }));
show('Filtered to Globex, as HR:', await denseSearch(question, { k: 5, tenant: 'globex', groups: ['hr'] }));
console.log('\n⚠ = belongs to another company. The playground now has company and role chips that pass these filters.');
process.exit(0);
