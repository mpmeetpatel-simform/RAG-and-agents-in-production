// LLM as judge
// Grade three answers against the expected answer. One is right, one is wrong, one says more than needed.
//
// Needs: ChatGPT (sign in on the app's Setup page).
import { judge } from '../../lib/answer.ts';
import { needChat } from '../../lib/ai.ts';

const question = 'How many vacation days do I get per year?';
const expected = '25 days of annual leave';
const answers = [
  'You get 25 days of annual leave a year, plus public holidays.',
  'You get 20 days of holiday per year.',
  'Full-time staff get 25 days a year. You can also carry over up to 5 unused days until 31 March.',
];

console.log(`question: ${question}\nexpected: ${expected}\n`);
await needChat();
for (const given of answers) console.log(`${(await judge(question, expected, given)) ? 'YES' : 'NO '}  ${given}`);
