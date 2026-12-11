// Text → tokens: build a tokenizer
// Train a byte-pair-encoding (BPE) tokenizer on Simform's handbook, watch the pieces it learns, then cut Leo's question into tokens.
// Needs nothing: runs on Node alone. Real tokenizers use this same algorithm, trained on far more text.
import { SIMFORM } from '../../data/corpus.ts';
import { encode, trainBpe } from '../../lib/tiny.ts';

const text = SIMFORM.filter(d => d.md).map(d => d.md!.replace(/^#+ /gm, '')).join('\n'); // the text, without markdown's # marks
const MERGES = 400;
const question = process.argv.slice(2).join(' ') || 'How many vacation days do I get?';

// 1. Training: start from single characters, then glue the most frequent neighbouring pair, again and again.
const bpe = trainBpe(text, MERGES);
const show = (t: string) => `[${t.replace(/ /g, '·').replace(/\n/g, '↵')}]`; // a leading space is part of the token: shown as ·
console.log(`Trained on ${text.length.toLocaleString('en')} characters of Simform text.`);
console.log(`Started with ${bpe.vocab.length - bpe.merges.length} single characters, learned ${bpe.merges.length} merges.\n`);
console.log('The first 12 merges (the most common pairs):');
bpe.merges.slice(0, 12).forEach(([a, b], i) => console.log(`  ${String(i + 1).padStart(2)}. ${show(a)} + ${show(b)} → ${show(a + b)}`));
console.log(`\nThe last 3: ${bpe.merges.slice(-3).map(([a, b]) => show(a + b)).join(' ')}`);

// 2. Using it: replay the merges, in the order they were learned, on new text.
for (const n of [0, 50, MERGES]) {
  const toks = encode(bpe, question, n);
  console.log(`\nWith ${String(n).padStart(3)} merges: ${toks.length} tokens  ${toks.map(t => show(t.piece)).join('')}`);
}
const toks = encode(bpe, question);
console.log(`\nThe model never sees the letters, only the IDs:\n  ${toks.map(t => t.id).join(', ')}`);

// 3. Words it saw often become one token. Rare words and codes stay in pieces.
console.log('\nCommon vs rare:');
for (const w of [' leave', ' employees', ' vacation', ' E-4471']) console.log(`  ${show(w).padEnd(14)} → ${encode(bpe, w).map(t => show(t.piece)).join('')}`);
console.log(`\nVocabulary here: ${bpe.vocab.length} tokens. GPT-2's: 50,257. Qwen3's: 151,936 (from their published configs).`);
