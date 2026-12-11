// One search isn't enough
// Ask a question that needs two spreadsheets and then the right team page, and see what one search gives the LLM.
import { search } from '../../lib/search.ts';

const question = 'The department with the most sick days per person in Q1: who leads it, and when is its weekly team meeting?';
console.log(`“${question}”\n\nOne search (hybrid + reranker), the top 5 the LLM would read:`);
const hits = await search(question, 'rerank', { k: 5, tenant: 'simform' });
for (const [i, h] of hits.entries()) console.log(`  ${i + 1}. ${h.path} › ${h.heading}`);

const has = (path: string) => hits.some(h => h.path === path);
const teams = hits.filter(h => h.path.startsWith('simform/teams/')).map(h => h.path.split('/').pop()!.replace('.md', ''));
console.log(`
To answer, you need:
  1. sick days per department                      ${has('simform/sick-days-2026-q1.xlsx') ? 'found' : 'missing'}
  2. people and heads per department (org chart)   ${has('simform/org-chart.csv') ? 'found' : 'missing'}
  3. the right team's page, for the meeting time   ${teams.includes('support') ? 'found, by luck' : teams.length ? `missing: got ${teams.join(', ')} instead` : 'missing'}

The answer: Support (63 days for 60 people, the most per person), led by Leo Costa, meeting on Tuesday at 09:00.
Which team page to read depends on steps 1 and 2. One search, made before anything is known, can't plan that.`);
process.exit(0);
