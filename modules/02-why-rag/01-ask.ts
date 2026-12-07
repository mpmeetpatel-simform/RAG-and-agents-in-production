// Ask without, then with, the page
// The same question twice: first with nothing else, then with Acme's page pasted in front of it.
import { chat, needChat } from '../../lib/ai.ts';

const question = process.argv.slice(2).join(' ') || 'How many vacation days do Acme employees get per year?';
const page = 'Acme Employee Handbook › Annual leave\nFull-time staff get 25 days of annual leave a year, plus public holidays.';
await needChat();

console.log(`— question —\n${question}\n`);
console.log('— 1. no files —');
console.log(await chat(question));

const system = 'Answer only from the sources below. After each fact, write its source number, like [1]. If the sources don\'t say, answer "I don\'t know."';
const prompt = `Sources:\n[1] ${page}\n\nQuestion: ${question}`;
console.log(`\n— 2. with the page —\nsystem: ${system}\nuser:\n${prompt}\n`);
console.log(await chat(prompt, { system }));
process.exit(0);
