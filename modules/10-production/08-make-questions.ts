// Draft test questions with the LLM
// The LLM reads a document and suggests questions with their quotes. You check them before they go into the answer key.
// @manual Writes draft questions to a file for you to check.
//
// Needs: ChatGPT (sign in on the app's Setup page). Writes data/questions.draft.jsonl, never the real file.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chat, needChat } from '../../lib/ai.ts';

const file = process.argv[2] ?? 'data/docs/simform/remote-work-policy.md';
const text = await readFile(file, 'utf8');

await needChat();
const reply = await chat(
  `Read this company document and write 3 questions an employee might really ask, that it answers.
For each, give the exact sentence fragment (5–12 words, copied character for character) that answers it.
Reply as JSON lines only: {"q": "...", "answer": "...", "quote": "..."}

${text}`,
);

const drafts = reply.trim().split('\n').filter(l => l.trim().startsWith('{')).map(l => JSON.parse(l));
let ok = 0;
for (const d of drafts) {
  // The quote must really be in the document, word for word, or the eval can never match it.
  const found = text.includes(d.quote);
  if (found) ok++;
  console.log(`${found ? '✓' : '✗ quote not in document'}  ${d.q}\n     quote: "${d.quote}"`);
}
const out = join(import.meta.dirname, '..', '..', 'data', 'questions.draft.jsonl');
await writeFile(out, drafts.map(d => JSON.stringify({ ...d, tenant: 'simform', tags: [] })).join('\n') + '\n');
console.log(`\n${ok}/${drafts.length} quotes check out. Read data/questions.draft.jsonl, keep the good ones, and paste them into data/questions.jsonl.`);
