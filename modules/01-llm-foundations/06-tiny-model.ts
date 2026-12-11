// Train a language model in one second
// A model that predicts the next word by counting what followed the last 2 words in its training text. Train it, then ask it about Simform.
// Needs nothing: runs on Node alone. Its whole training text is the 16 sentences in lib/tiny.ts.
import { generate, nextWords, TINY_WEB, trainNgram } from '../../lib/tiny.ts';

// 1. Training: read the text once and count. These counts are the model's "weights".
const model = trainNgram(TINY_WEB);
console.log(`Trained on ${TINY_WEB.length} sentences. It learned ${model.size} contexts.\n`);
const peek = (text: string) => {
  const { context, options } = nextWords(model, text);
  console.log(`after “${context}”: ${options.map(o => `${o.word} ${(o.p * 100).toFixed(0)}% (seen ${o.n}×)`).join(', ')}`);
};
peek('The capital of France is');
peek('full-time staff get');

// 2. Using it: pick the likeliest next word, add it, repeat. The training text is not used any more; only the counts.
console.log('\nWriting, one word at a time:');
for (const prompt of ['The capital of France is', 'At Simform, full-time staff get', 'At Simform, the primary caregiver gets']) console.log(`  ${prompt} → ${generate(model, prompt).join(' ')}`);

// 3. Compare with Simform's own files.
console.log(`
Simform's handbook says 25 days. Its parental leave policy says 20 weeks (since 1 March 2026).
The model never read a word about Simform. It still answered, in the right shape and with confidence,
because “staff get” is usually followed by “20” in what it read. Likely, not true: that's a hallucination.`);
