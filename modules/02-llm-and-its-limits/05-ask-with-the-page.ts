// An open-book answer
// Build the prompt that hands the model Simform's page with Leo's question, then send it to a real model: with the page, then without.
// The prompt is printed with no service at all. Sending it needs a ChatGPT account, signed in on the app's Setup page.
import { buildPrompt, SYSTEM } from '../../lib/prompt.ts';
import { estimate, PAGES } from '../../lib/limits.ts';

const { question, source } = PAGES[1]!; // the baby in May: Simform's policy changed on 1 March 2026
const prompt = buildPrompt(question, [source]);

// 1. The prompt: rules (system), then numbered sources, then the question.
console.log(`— system —\n${SYSTEM}\n`);
console.log(`— user —\n${prompt}\n`);
console.log(`≈${estimate(SYSTEM + prompt)} tokens, instead of every file Simform has.\n`);

// 2. Send it. Then send the bare question, for comparison.
const { chat, needChat } = await import('../../lib/ai.ts');
await needChat();
console.log(`— answer, with the page —\n${await chat(prompt, { system: SYSTEM, title: 'Asked ChatGPT, with the page' })}\n`);
console.log(`— answer, without it —\n${await chat(question, { title: 'Asked ChatGPT, no page' })}`);
process.exit(0);
