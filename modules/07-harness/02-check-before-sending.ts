// ② Check before sending
// The same agent and the same two lines of instructions. Around it, code: each tool tried twice, and the answer checked against what came back.
//
// Needs: ChatGPT. With a TinyFish key it also runs once with the search working: a good answer must still go through.
import { isLoopFinished, streamText, tool } from 'ai';
import { z } from 'zod';
import { chatModel, needChat, thinking } from '../../lib/ai.ts';
import { check, collect, FIXED, nothing, type Got } from '../../lib/check.ts';
import { hasSearchKey, readPage, searchWeb } from '../../lib/web.ts';

const question = process.argv.slice(2).join(' ') || 'What is the newest Node.js LTS version, and until when is it supported?';
await needChat();
const { model } = await chatModel();
const today = new Date().toDateString();
const down = async (): Promise<never> => { throw new Error('TinyFish said 429: Too many requests'); };

/** The harness around one tool: try once more a second later, and write down what came back. */
const retried = <I, O>(got: Got, run: (input: I) => Promise<O>) => async (input: I) => {
  try {
    const out = await run(input).catch(async () => { await new Promise(r => setTimeout(r, 1000)); return run(input); });
    collect(got, out);                   // the links it brought back
    return out;
  } catch (e) { got.failed++; throw e; }
};

async function ask(working: boolean) {
  const got = nothing();
  const result = streamText({
    model,
    system: `Search the web to answer. Link each fact.
    Today is ${today}.`,                                     // the same two lines as step 01
    tools: {
      web_search: tool({ description: 'Search the web. Top 5 results.', inputSchema: z.object({ query: z.string() }),
        execute: retried(got, working ? ({ query }: { query: string }) => searchWeb(query) : down) }),
      read_page: tool({ description: 'Read one web page.', inputSchema: z.object({ url: z.string() }),
        execute: retried(got, working ? ({ url }: { url: string }) => readPage(url).then(p => ({ url, ...p })) : down) }),
    },
    stopWhen: isLoopFinished(),
    prompt: question,
    providerOptions: thinking(),
  });
  const draft = await result.text;

  const problems = check(draft, got);    // the code reads the answer, before anyone sees it
  const sent = !problems.length ? draft : got.failed && !got.links.length ? FIXED.down('the web') : FIXED.unchecked;

  console.log(`── Web search ${working ? 'working' : 'down (429)'} · ${got.failed} failed, ${got.links.length} links came back`);
  console.log(`The LLM wrote:  ${draft.replace(/\s*\n+\s*/g, ' ')}`);
  console.log(problems.length ? `The check:      ✗ ${problems.join('\n                ✗ ')}` : 'The check:      ✓ every link is one a tool returned');
  console.log(`Sent:           ${sent.replace(/\s*\n+\s*/g, ' ')}\n`);
}

console.log(`You: ${question}\n`);
await ask(false);
if (hasSearchKey()) await ask(true);
else console.log('No TinyFish key: the run with the search working is skipped (Setup → Web search → TinyFish).');
process.exit(0);
