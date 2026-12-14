// ⑥ When the files don't say
// Leo asks something no Simform file answers. Search still returns 5 chunks (the nearest, not the right ones),
// so the rule “if the sources don't say, say I don't know” is what stops a made-up answer.
//
// Needs: step 3 first, and ChatGPT signed in on the app's Setup page.
import { chat, needChat } from '../../lib/ai.ts';
import { answer, buildPrompt } from '../../lib/answer.ts';
import { retrieve } from '../../lib/rag.ts';

const question = process.argv.slice(2).join(' ') || 'Can I bring my dog to the office?';
const LOOSE = 'You are a helpful HR assistant. Use the sources to answer the question.';
const hits = await retrieve(question);
console.log(`“${question}”\nthe nearest chunks: ${hits.map(h => `${h.heading.split(' › ').at(-1)} (${h.score.toFixed(2)})`).join(', ')}\n`);

await needChat();
const [loose, strict] = await Promise.all([chat(buildPrompt(question, hits), { system: LOOSE }), answer(question, hits)]);
console.log(`without the rule:  ${loose.replace(/\n+/g, ' ')}\n`);
console.log(`with the rule:     ${strict.replace(/\n+/g, ' ')}`);
