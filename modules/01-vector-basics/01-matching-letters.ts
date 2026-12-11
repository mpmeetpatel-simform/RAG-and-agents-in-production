// The problem: search matches letters
// Ask Simform's intranet Leo's questions two old ways: keyword search and a scripted chatbot. Neither understands what he means.
// Needs nothing: runs on Node alone, over Simform's own texts.
import { keywordSearch, keywords, LEO, RULES, scriptedBot, SECTIONS } from '../../lib/before.ts';

console.log(`Simform's intranet: ${SECTIONS.length} sections of text, from ${new Set(SECTIONS.map(s => s.doc)).size} documents.`);
console.log('The answer Leo wants is in “Employee Handbook › Annual leave”: 25 days a year.\n');

for (const question of LEO) {
  console.log(`Leo asks: “${question}”`);

  // 1. Keyword search: find sections that contain the same words, letter for letter.
  const hits = keywordSearch(question);
  console.log(`  keyword search, for the words [${keywords(question).join(', ')}]:`);
  if (!hits.length) console.log('    nothing found');
  for (const h of hits) console.log(`    ${h.score} word(s) ${JSON.stringify(h.found)}  →  ${h.doc} › ${h.heading}`);

  // 2. A scripted chatbot: a person wrote a pattern and a fixed reply for each topic.
  const bot = scriptedBot(question);
  console.log(`  scripted bot: ${bot.rule ? `matched ${bot.rule.says}` : 'no rule matched'}  →  “${bot.reply}”\n`);
}

console.log(`The bot has ${RULES.length} rules. Every new way of asking needs another rule, written by hand.`);
console.log('Search finds the word “days” everywhere, but not the meaning “annual leave”. No one could just ask in plain English.');
