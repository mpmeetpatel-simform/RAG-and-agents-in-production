// ④ Find the nearest
// Leo asks “How many vacation days do I get?”. Turn it into numbers, and ask Qdrant for the 5 nearest chunks.
// The handbook says “annual leave”, not “vacation days”: search by meaning still finds it.
//
// Needs: step 3 first.
import { embedQuery } from '../../lib/ai.ts';
import * as qdrant from '../../lib/qdrant.ts';
import { retrieve } from '../../lib/rag.ts';

const question = process.argv.slice(2).join(' ') || 'How many vacation days do I get?';
const vector = await embedQuery(question);
console.log(`“${question}” → ${vector.length.toLocaleString('en')} numbers: [${vector.slice(0, 4).map(x => x.toFixed(3)).join(', ')}, …]\n`);
console.log(`POST /collections/${qdrant.COLLECTION}/points/query`, JSON.stringify({ ...qdrant.searchRequest(vector, 5), query: '[the numbers above]' }), '\n');

const started = performance.now();
const hits = await retrieve(question, 5, vector);
for (const h of hits) console.log(`${h.score.toFixed(3)}  ${h.path} › ${h.heading}\n       ${h.content.slice(0, 100)}…\n`);
console.log(`${Math.round(performance.now() - started)} ms. Try your own: node modules/03-basic-rag/04-search.ts when do I need a doctor's note`);
