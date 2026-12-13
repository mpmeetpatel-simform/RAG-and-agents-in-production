// Training: guess, check, adjust
// A tiny model reads five sentences one at a time. Before each, it guesses what comes after “staff get”; then it checks and learns.
// Needs nothing: runs on Node alone. The model counts instead of adjusting numbers, but it plays the same guessing game.
import { nextWords, TINY_WEB, trainNgram, words } from '../../lib/tiny.ts';

const LESSONS = TINY_WEB.filter(t => /staff get/.test(t)); // made-up companies' leave rules
const chances = (k: number) => (k ? nextWords(trainNgram(LESSONS.slice(0, k)), 'staff get').options : []);
const show = (k: number) => chances(k).map(o => `${o.word} ${Math.round(o.p * 100)}%`).join('  ') || 'no idea yet';

LESSONS.forEach((sentence, k) => {
  const w: string[] = words(sentence), real = w[w.indexOf('get') + 1]!, guess = chances(k)[0]?.word;
  console.log(`${k + 1}. ${sentence}`);
  console.log(`   guessed “${guess ?? '?'}”, the text says “${real}”  ${guess === real ? '✓' : '✗'}`);
  console.log(`   after “staff get” now: ${show(k + 1)}\n`);
});
console.log('Each check nudged its guesses toward the real word. A real model does this on trillions of words,');
console.log('adjusting numbers called weights. Then the text is thrown away: only the weights are kept.');
