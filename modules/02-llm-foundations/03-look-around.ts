// Each word looks at the others
// “leave” alone could mean time off or going home. In a sentence it looks at the other words and takes on their meaning.
// Needs nothing: runs on Node alone. The vectors and how much it looks are a hand-made toy; the mixing is the real idea.
import { LEAVE_ALONE, LEAVE_SENTENCES, leaveInContext, leaning } from '../../lib/tiny.ts';

/** A line from “time off” to “going home”, with a ● where the meaning sits. */
const scale = (v: number[]) => { const at = Math.round(leaning(v) * 20); return `time off ${'─'.repeat(at)}●${'─'.repeat(20 - at)} going home`; };

console.log('“leave” on its own:');
console.log(`  ${scale(LEAVE_ALONE)}\n`);

LEAVE_SENTENCES.forEach((sentence, s) => {
  console.log(`“${sentence.map(([t]) => t).join(' ').replace(' ?', '?')}”`);
  // 1. How much “leave” looks at each word.
  for (const [t, , w] of sentence) console.log(`  ${t.padEnd(7)} ${'█'.repeat(Math.round(w * 40)).padEnd(15)} ${Math.round(w * 100)}%`);
  // 2. It mixes in their meaning, by those amounts.
  console.log(`  “leave” here: ${scale(leaveInContext(s))}`);
  // 3. Cross out the words it looked at most: the meaning fades.
  const top = sentence.map(([t, , w], i) => ({ t, w, i })).filter(x => x.t !== 'leave').sort((a, b) => b.w - a.w).slice(0, 2);
  console.log(`  without ${top.map(x => `“${x.t}”`).join(' and ')}: ${scale(leaveInContext(s, new Set(top.map(x => x.i))))}\n`);
});
console.log('Looking at the other words like this is called attention. A real model does it for every word, in every layer.');
