// A confident made-up answer, from a real model
// Ask ChatGPT Leo's question three times, with no Simform files. Each answer sounds sure. Are they the same? Are they true?
// Needs a ChatGPT account, signed in on the app's Setup page.
import { chat, needChat } from '../../lib/ai.ts';

const question = process.argv.slice(2).join(' ') || 'How many weeks of parental leave does Simform give the primary caregiver? One short sentence.';
await needChat();
console.log(`Question: ${question}\n`);
for (let i = 1; i <= 3; i++) console.log(`${i}. ${(await chat(question, { title: `Asked ChatGPT, try ${i}` })).trim()}\n`);
console.log('The true answer is in Simform\'s parental leave policy: 20 weeks (since 1 March 2026). The model never read it.');
console.log('It either guesses, hedges, or asks for the document. It can\'t look anything up on its own.');
process.exit(0);
