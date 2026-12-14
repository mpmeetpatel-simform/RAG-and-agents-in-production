// Words as numbers, and how SimAI compares them
// Score words like films, find each word's closest meaning by cosine, then match Leo's short question against long pages.
// Needs nothing: runs on Node alone. The scores are a hand-made toy.
import { cosine, MEASURE_NAME, MEASURES, nearest, pages, pick, QUESTION, REAL_SIZE, RIGHT, WORD_AXES, WORDS } from '../../lib/vectors.ts';

// 1. Every word gets two scores.
console.log(`word       ${WORD_AXES.join(' · ')}`);
for (const w of WORDS) console.log(`${w.name.padEnd(10)} [${w.v.join(', ')}]`);

// 2. Closest meaning to "vacation", by cosine. No letters in common with "leave", nearly the same mix.
console.log('\nClosest to “vacation”:');
for (const w of nearest('vacation')) console.log(`  ${w.name.padEnd(9)} ${'█'.repeat(Math.round(Math.max(0, w.score) * 30)).padEnd(31)}${w.score.toFixed(3)}`);

// 3. SimAI: Leo's one-line question against a long leave page and pages of payroll text of every length.
console.log(`\n${QUESTION.name}  [${QUESTION.v.join(', ')}]`);
for (const payLines of [1, 4, 8]) {
  const items = pages(3, payLines);
  console.log(`\nLeave page 3 lines, payroll page ${payLines} line${payLines > 1 ? 's' : ''}:`);
  for (const m of MEASURES) console.log(`  ${MEASURE_NAME[m].padEnd(12)} picks ${pick(QUESTION.v, items, m).best.name}${m === RIGHT.simai ? '   ✓ use this' : ''}`);
}
console.log(`\ncosine(question, leave page) = ${cosine(QUESTION.v, pages()[0]!.v).toFixed(3)} at any length.`);
console.log(`\nReal models learn these numbers from text: ${REAL_SIZE.toLocaleString('en')} per word, and none has a name. Chapter 3 uses them to find pages.`);
