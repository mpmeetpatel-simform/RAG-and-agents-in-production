// Dense search and error codes
// Ask for one exact error code and see what search by meaning returns.
import { denseSearch } from '../../lib/search.ts';

const question = process.argv.slice(2).join(' ') || 'How do I fix error E-4471?';
const code = question.match(/E-\d{4}/)?.[0];
console.log(`“${question}”\n`);
const hits = await denseSearch(question, { k: 5, tenant: 'simform' });
let right = 0;
for (const [i, h] of hits.entries()) {
  const codes = [...new Set(`${h.heading} ${h.content}`.match(/E-\d{4}/g) ?? [])];
  const mark = !code ? ' ' : codes.includes(code) ? '✓' : codes.length ? '✗' : ' ';
  if (mark === '✓') right++;
  console.log(`${i + 1}. ${mark} ${h.score.toFixed(3)}  ${h.heading}\n       ${h.content.slice(0, 90)}…`);
}
if (code) console.log(`\n✓ = about ${code}   ✗ = a different code.\nOnly ${right} of 5 are about ${code}. To the model, every error code means roughly the same thing: “something is broken”.`);
process.exit(0);
