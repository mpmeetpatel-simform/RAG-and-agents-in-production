// ① An agent: an LLM, instructions, tools, a loop
// The AI SDK's streamText with two tools, web_search (TinyFish) and read_page, asked again with each result until it answers.
//
// Needs: ChatGPT, and a TinyFish key (paste it on the app's Setup page, Web search → TinyFish; it's free).
import { isLoopFinished, streamText, tool } from 'ai';
import { z } from 'zod';
import { chatModel, needChat, thinking } from '../../lib/ai.ts';
import { hasSearchKey, readPage, searchWeb } from '../../lib/web.ts';

const question = process.argv.slice(2).join(' ') || 'What is the newest Node.js LTS version, and until when is it supported?';
await needChat();
if (!hasSearchKey()) { console.log('This step needs a TinyFish key. Paste one on the app\'s Setup page (Web search → TinyFish), or set TINYFISH_API_KEY in .env.'); process.exit(1); }
const { model } = await chatModel();
const today = new Date().toDateString();

console.log(`You: ${question}\n`);
const result = streamText({
  model,                                                     // 1. an LLM
  system: `Search the web to answer. Link each fact.
    Today is ${today}.`,                                     // 2. its job (and the date: the LLM can't know it)
  tools: {                                                   // 3. what it may ask for
    web_search: tool({
      description: 'Search the web. Top 5 results.',
      inputSchema: z.object({ query: z.string() }),
      execute: ({ query }) => searchWeb(query),              //    your code runs it: TinyFish
    }),
    read_page: tool({                                        //    a second tool: the LLM picks which one it needs
      description: 'Read one web page.',
      inputSchema: z.object({ url: z.string() }),
      execute: ({ url }) => readPage(url),
    }),
  },
  stopWhen: isLoopFinished(),                                // 4. ask again with each result, until it answers
  prompt: question,
  providerOptions: thinking(),
  onStepFinish: step => { for (const c of step.toolCalls) console.log(`  the LLM asks for  ${c.toolName}(${JSON.stringify(c.input)})`); },
});
for await (const t of result.textStream) process.stdout.write(t);
console.log(`\n\nThe LLM was asked ${(await result.steps).length} times.`);
process.exit(0);
