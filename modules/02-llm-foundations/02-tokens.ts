// Text → tokens → IDs
// Cut Leo's question into tokens with a small tokenizer, see each token's ID, and see rare words split into pieces.
// Needs nothing: runs on Node alone. The tokenizer learns its pieces from Simform's own text, the way real ones do.
import { SIMFORM } from '../../data/corpus.ts';
import { encode, trainBpe } from '../../lib/tiny.ts';

const text = SIMFORM.filter(d => d.md).map(d => d.md!.replace(/^#+ /gm, '')).join('\n'); // Simform's text, without markdown's # marks
const question = process.argv.slice(2).join(' ') || 'How many vacation days do I get?';
const show = (t: string) => `[${t.replace(/ /g, '·')}]`; // a space in front of a word belongs to its token: shown as ·

// 1. Build the word list: common words become one token each, the rest stay in pieces.
const bpe = trainBpe(text, 400);
console.log(`Word list learned from Simform's text: ${bpe.vocab.length} tokens.\n`);

// 2. Text → tokens → IDs. From here on, the model only sees the numbers.
const toks = encode(bpe, question);
console.log(`“${question}”`);
console.log(`  tokens: ${toks.map(t => show(t.piece)).join(' ')}`);
console.log(`  IDs:    ${toks.map(t => t.id).join(', ')}`);
console.log(`  ${question.length} characters → ${toks.length} tokens`);

// 3. Common words are one token. Rare words are cut into pieces.
console.log('\nCommon vs rare:');
for (const w of [' leave', ' holiday', ' reimbursement', ' Zorblax']) console.log(`  ${show(w).padEnd(16)} → ${encode(bpe, w).map(t => show(t.piece)).join(' ')}`);
console.log('\nA real model\'s list is far bigger: Qwen3 has 151,936 tokens (its published config). Step 06 asks it.');
