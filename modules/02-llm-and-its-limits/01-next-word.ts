// Be the LLM: guess the next word
// Write the answer to Leo's question one word at a time: look at the chances, pick one, repeat. Then let it pick by itself.
// Needs nothing: runs on Node alone. The chances are a hand-made toy; a real model scores every token it knows.
import { joinWords, nextOptions, seeded, writeAnswer } from '../../lib/tiny.ts';

console.log('Leo asks: “How many vacation days do I get?”\n');

// 1. One guess at a time: the chances for the next word, then the likeliest one.
const written: string[] = [];
for (let o = nextOptions(written); o.length; o = nextOptions(written)) {
  console.log(`  “${joinWords(written)}…”`.padEnd(46) + o.map(x => `${x.word} ${Math.round(x.p * 100)}%`).join('   '));
  written.push(o[0]!.word); // always take the likeliest
}
console.log(`\nAlways the likeliest: “${joinWords(written)}”  (${written.length} guesses in a row)`);

// 2. Let it pick: likelier words win more often, not always. The same seed gives the same picks, so you can check.
console.log('\nLet it pick, five times:');
const random = seeded(7);
for (let i = 0; i < 5; i++) console.log(`  “${joinWords(writeAnswer(random))}”`);
console.log('\nSometimes 25, sometimes 20. Both sound fine to it: it picks what sounds likely, not what is true.');
