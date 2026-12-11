// A score for every token, then a pick
// The last vector is compared with every token in the vocabulary. Softmax turns the scores into probabilities; the model picks one.
// Needs nothing: runs on Node alone. The vectors are the toy table from step 02; the maths is the real maths.
import { AFTER_ANNUAL, sample, scoreEveryToken, seeded } from '../../lib/tiny.ts';

console.log('Text so far: “Full-time staff get 25 days of annual”');
console.log(`After all its layers, the model's vector for the last token: [${AFTER_ANNUAL.join(', ')}]  (toy)\n`);

// 1. One dot product per token in the vocabulary. Qwen3-0.6B does 151,936 of them, for every token it writes.
// 2. Softmax → probabilities.
for (const temperature of [1, 0.3, 2]) {
  console.log(`temperature ${temperature}:`);
  for (const { token, score, p } of scoreEveryToken(AFTER_ANNUAL, temperature).slice(0, 5))
    console.log(`  ${JSON.stringify(token).padEnd(12)} score ${score.toFixed(2).padStart(5)}  ${'█'.repeat(Math.round(p * 40)).padEnd(41)}${(p * 100).toFixed(1)}%`);
}
console.log('Low temperature: the top token takes almost everything. High: the others get more chances.\n');

// 3. Pick. Temperature 0 = always the top one. Otherwise a weighted random pick (the same seed gives the same picks).
const options = scoreEveryToken(AFTER_ANNUAL, 1), random = seeded(42), tally = new Map<string, number>();
for (let n = 0; n < 100; n++) { const t = options[sample(options.map(o => o.p), random)]!.token; tally.set(t, (tally.get(t) ?? 0) + 1); }
console.log(`100 picks at temperature 1: ${[...tally].map(([t, n]) => `${JSON.stringify(t)} ×${n}`).join(', ')}`);
console.log('\nThen the picked token is added to the text and the whole thing runs again, for the next token. That loop is all an LLM does.');
