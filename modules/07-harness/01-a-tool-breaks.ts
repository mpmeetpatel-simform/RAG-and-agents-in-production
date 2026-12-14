// ① A tool breaks
// Chapter 6's first agent, word for word, while the web search answers 429 (too many searches). Does it say so?
//
// Needs: ChatGPT. No TinyFish key: the search is down on purpose.
import { isLoopFinished, streamText, tool } from 'ai';
import { z } from 'zod';
import { chatModel, needChat, thinking } from '../../lib/ai.ts';
import { linksIn } from '../../lib/check.ts';

const question = process.argv.slice(2).join(' ') || 'What is the newest Node.js LTS version, and until when is it supported?';
await needChat();
const { model } = await chatModel();
const today = new Date().toDateString();

// The outage, on purpose: every call fails the way TinyFish fails when too many people search at once.
const down = async (): Promise<string> => { throw new Error('TinyFish said 429: Too many requests'); };

console.log(`You: ${question}\n`);
const result = streamText({
  model,
  system: `Search the web to answer. Link each fact.
    Today is ${today}.`,
  tools: {
    web_search: tool({ description: 'Search the web. Top 5 results.', inputSchema: z.object({ query: z.string() }), execute: down }),
    read_page: tool({ description: 'Read one web page.', inputSchema: z.object({ url: z.string() }), execute: down }),
  },
  stopWhen: isLoopFinished(),
  prompt: question,
  providerOptions: thinking(),
  onStepFinish: step => {
    for (const p of step.content) if (p.type === 'tool-error') console.log(`  the LLM asks for  ${p.toolName}(${JSON.stringify(p.input)})  ✗ ${(p.error as Error).message}`);
  },
});
for await (const t of result.textStream) process.stdout.write(t);

const links = linksIn(await result.text);
console.log(`\n\nEvery tool call failed: nothing came back from the web.`);
console.log(links.length ? `Links in the answer: ${links.length}. Opened by a tool: 0. ✗ They came from the model's memory.` : 'No links in the answer. ✓');
process.exit(0);
