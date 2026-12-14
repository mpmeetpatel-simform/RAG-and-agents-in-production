// Does Simform fit in one request?
// Count the tokens in all of Simform's files, compare with real context windows, and work out what pasting everything into every question would cost.
// Needs nothing: runs on Node alone. Token counts are estimates (4 characters ≈ 1 token).
import { ALL_TOKENS, estimate, FILES, PAGES, runChat, WINDOWS } from '../../lib/limits.ts';

const fmt = (n: number) => Math.round(n).toLocaleString('en');

// 1. How big is Simform?
console.log(`Simform: ${FILES.length} files, ≈${fmt(ALL_TOKENS)} tokens in all. The biggest:`);
for (const f of FILES.slice(0, 5)) console.log(`  ${f.path.padEnd(40)} ≈${fmt(f.tokens).padStart(5)} tokens`);

// 2. Against real context windows. The window holds everything: instructions, files, chat, question AND the answer being written.
const answerRoom = 500;
console.log(`\nAll files + room for a ${answerRoom}-token answer = ≈${fmt(ALL_TOKENS + answerRoom)} tokens. Does it fit?`);
for (const w of WINDOWS) {
  const need = ALL_TOKENS + answerRoom;
  console.log(`  ${w.name.padEnd(32)} ${fmt(w.tokens).padStart(7)} tokens  ${need <= w.tokens ? `fits, ${Math.round((need / w.tokens) * 100)}% full` : `doesn't fit: ${(need / w.tokens).toFixed(1)}× too big`}   (${w.source})`);
}

// 3. The chat fills the window too: the model remembers nothing, so the app re-sends it every turn. How fast does it grow?
const window = WINDOWS[1]!.tokens, turns = runChat(true);
const perTurn = (turns.at(-1)!.tokens - turns[0]!.tokens) / (turns.length - 1); // a message and its reply
console.log(`\nLeo's chat grows ≈${Math.round(perTurn)} tokens a turn. In ${fmt(window)} tokens, with no files, that's about ${fmt((window - answerRoom) / perTurn)} turns.`);
console.log(`Then the app must drop the oldest messages, and Leo's name goes with them. With all the files pasted in, there's no room at all.`);

// 4. Even when it fits, every question reads (and pays for) every token. 400 people, 3 questions a day each.
const perDay = 400 * 3, page = Math.round(PAGES.reduce((s, p) => s + estimate(p.source.content), 0) / PAGES.length);
console.log(`\n${fmt(perDay)} questions a day:`);
console.log(`  paste every file into every question: ${fmt(ALL_TOKENS * perDay).padStart(10)} tokens read a day`);
console.log(`  paste only the one page that answers: ${fmt(page * perDay).padStart(10)} tokens read a day (≈${page} tokens a page)`);
console.log(`\nAnd Simform's files are short on purpose. Chapter 4 adds Legal's 2,000-file archive.`);
