// Search in memory
// Compare one question with 20 sentences from the handbook and keep the top 3.
import { embed } from '../../lib/ai.ts';
import { cosine } from '../../lib/math.ts';

import { SENTENCES } from './sentences.ts'; // 20 sentences copied from Simform's handbook and policies

const question = process.argv[2] ?? 'How many vacation days do I get?';

// 1. Embed all sentences (in a real system this happens once, ahead of time).
const vectors = await embed(SENTENCES);
// 2. Embed the question.
const [q] = await embed([question]);
// 3. Compare the question with every sentence, and sort by score.
const ranked = SENTENCES.map((text, i) => ({ text, score: cosine(q!, vectors[i]!) })).sort((a, b) => b.score - a.score);

console.log(`question: "${question}"\n`);
console.log('rank  score  sentence');
ranked.slice(0, 3).forEach((r, i) => console.log(` ${i + 1}    ${r.score.toFixed(2)}   ${r.text}`));
console.log(`\nTry your own: node modules/03-vectors-and-similarity/04-search-in-memory.ts "can I park my electric car?"`);
