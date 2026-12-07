// Saying “I don't know”
// Ask things Acme's files don't answer, with and without the rule. A confident wrong answer is the worst outcome.
import { chat, needChat } from '../../lib/ai.ts';
import { answer, buildPrompt } from '../../lib/answer.ts';
import { search } from '../../lib/search.ts';

const questions = [
  'How many days of leave do I get when I move house?',
  'What is the dress code for the Berlin office?',
  'Is there a company pension?', // this one IS answered, as a control
];
const LOOSE = 'You are a helpful HR assistant. Use the sources to answer the question.';

await needChat();
for (const q of questions) {
  const hits = await search(q, 'dense', { k: 5 });
  const [loose, strict] = await Promise.all([chat(buildPrompt(q, hits), { system: LOOSE }), answer(q, hits)]);
  console.log(`\n${q}\n  loose prompt:  ${loose.replace(/\n+/g, ' ').slice(0, 200)}\n  our prompt:    ${strict.replace(/\n+/g, ' ').slice(0, 200)}`);
}
console.log('\nThe loose prompt tends to fill gaps with general knowledge. Ours admits it, and still answers the pension question.');
process.exit(0);
