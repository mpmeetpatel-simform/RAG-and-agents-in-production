// ② A subagent is a tool that runs an agent
// The AI SDK only: the main agent has one tool, ask_helper. Its `execute` runs a second agent with search_files, and returns only its answer.
//
// Needs: step 1 first (it fills schema ch07), the Embedder, Postgres and ChatGPT.
import { isLoopFinished, isStepCount, streamText, tool } from 'ai';
import { z } from 'zod';
import { chatModel, needChat, thinking } from '../../lib/ai.ts';
import { person, search7, TODAY } from '../../lib/subagents.ts';

const question = process.argv.slice(2).join(' ') || 'Is anyone in HR or IT off next week? Their head or one of their leads.';
await needChat();
const { model } = await chatModel();
const arjun = person('arjun')!;

// The tool every helper gets: chapter 6's search, as Arjun. The keys come from his login, never from the LLM.
const search_files = tool({
  description: "Search Simform's files. Top 5 pages.",
  inputSchema: z.object({ query: z.string() }),
  execute: async ({ query }) => (await search7(query, arjun.keys)).map(h => `${h.heading}\n${h.content}`).join('\n\n'),
});

let n = 0;
const result = streamText({
  model,
  system: `Answer from what your helpers report. Give each department to its own helper, in the same step.
    A helper sees only the task you write: say who, what, which dates. Today is ${TODAY}.`,
  tools: {
    ask_helper: tool({                                         // the main agent's only tool…
      description: 'Give one part of the question to a helper agent. Returns its short report.',
      inputSchema: z.object({ task: z.string() }),
      execute: async ({ task }) => {                           // …and your code runs another agent
        const me = ++n;
        console.log(`  helper ${me} gets:  “${task}”`);
        const helper = streamText({
          model,
          system: `Search Simform's files to do the task. Report what you found, short. Today is ${TODAY}.`,
          tools: { search_files },                             // fewer tools: it can't start helpers
          stopWhen: isStepCount(6),                            // a loop of its own, with its own limit
          prompt: task,                                        // it starts blank: the task is all it knows
          providerOptions: thinking(),
        });
        const report = await helper.text, steps = await helper.steps;
        const searches = steps.flatMap(s => s.toolCalls).length;
        const read = steps.reduce((s, x) => s + (x.usage.inputTokens ?? 0), 0);
        console.log(`  helper ${me} did ${searches} searches and read ${read.toLocaleString('en')} tokens. It returns ${report.length} characters:\n    ${report.replace(/\n+/g, '\n    ')}\n`);
        return report;                                         // only its answer goes back to the main agent
      },
    }),
  },
  stopWhen: isLoopFinished(),
  prompt: question,
  providerOptions: thinking(),
});

console.log(`Arjun: ${question}\n`);
let text = '';
for await (const t of result.textStream) text += t;
console.log(`SimAI: ${text}\n`);
const steps = await result.steps;
console.log(`The main agent was asked ${steps.length} times and started ${n} helper${n === 1 ? '' : 's'}. At its last step it read ${(steps.at(-1)!.usage.inputTokens ?? 0).toLocaleString('en')} tokens:`);
console.log('the question and the helpers\' reports. None of the pages they read.');
process.exit(0);
