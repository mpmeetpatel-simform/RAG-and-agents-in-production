// With a real model: the next word
// Steps 02–06 with toys; now the same loop on a real model's weights. Look at its top 5 guesses for the next token, then ask it about Simform.
// Needs the small local model (Qwen3-0.6B): start “Small LLM” on the Setup page.
import '../../lib/env.ts'; // reads .env (the URLs of the local models)
const server = process.env.NEXT_URL ?? 'http://localhost:8084';
const start = process.argv.slice(2).join(' ') || 'The capital of France is';

async function nextTokens(text: string) {
  const res = await fetch(`${server}/completion`, { method: 'POST', body: JSON.stringify({ prompt: text, n_predict: 1, n_probs: 5, temperature: 0 }) })
    .catch(() => { throw new Error('The small model is not running. Start “Small LLM” on the Setup page.'); });
  const out = await res.json() as { completion_probabilities: { top_logprobs?: { token: string; logprob: number }[]; probs?: { tok_str: string; prob: number }[] }[] };
  const first = out.completion_probabilities[0]!;
  return (first.top_logprobs ?? []).map(o => ({ token: o.token, p: Math.exp(o.logprob) }))
    .concat((first.probs ?? []).map(o => ({ token: o.tok_str, p: o.prob })));
}

// 1. One step: the model gives a probability for every possible next token. We print the top 5.
console.log(`“${start}” → next token?`);
for (const { token, p } of await nextTokens(start)) console.log(`  ${JSON.stringify(token).padEnd(14)} ${'█'.repeat(Math.round(p * 30)).padEnd(30)} ${(p * 100).toFixed(1)}%`);

// 2. Writing a sentence is just that, in a loop: pick the likeliest token, add it, ask again.
let text = start;
for (let i = 0; i < 12; i++) text += (await nextTokens(text))[0]!.token;
console.log(`\n12 steps of “pick the likeliest, add it, repeat”:\n  ${text}`);

// 3. The same loop on something it never read: it still writes something that sounds likely.
const simform = 'At Simform, the primary caregiver gets this many weeks of parental leave:';
let made = simform;
for (let i = 0; i < 8; i++) made += (await nextTokens(made))[0]!.token;
console.log(`\nAbout a company it never read about:\n  ${made}\n\nIt never says “I don't know”: it always has a likeliest next token. That's a hallucination.`);
process.exit(0);
export {}; // a module, so top-level await works
