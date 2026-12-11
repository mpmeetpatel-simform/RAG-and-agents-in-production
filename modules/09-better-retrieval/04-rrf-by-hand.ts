// Merging two lists: RRF
// Run dense and keyword search for one question and merge them by position, showing the sum for each chunk.
import { denseSearch, keywordSearch, rrf } from '../../lib/search.ts';

const question = process.argv.slice(2).join(' ') || 'How do I fix error E-4471?';
const o = { k: 10, tenant: 'simform' };
const [dense, keyword] = await Promise.all([denseSearch(question, o), keywordSearch(question, o)]);
const pos = (list: { id: number }[], id: number) => { const i = list.findIndex(h => h.id === id); return i < 0 ? null : i + 1; };
const part = (p: number | null) => (p ? 1 / (60 + p) : 0);

console.log(`“${question}”\n\n dense  keyword   RRF score                          chunk`);
for (const h of rrf([dense, keyword]).slice(0, 6)) {
  const d = pos(dense, h.id), k = pos(keyword, h.id);
  const sum = `1/${d ? 60 + d : '–'} + 1/${k ? 60 + k : '–'} = ${(part(d) + part(k)).toFixed(4)}`;
  console.log(`  ${String(d ?? '–').padStart(4)}  ${String(k ?? '–').padStart(7)}   ${sum.padEnd(32)}  ${h.heading.slice(0, 50)}`);
}
console.log('\nA chunk high in both lists wins. A chunk in only one list can still make the top, if it is near the top of that list.');
process.exit(0);
