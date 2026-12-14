// ② A tool call is just text
// Tell the LLM about one tool and ask it something new. It doesn't answer: it writes a request. Nothing runs it.
//
// Needs: ChatGPT (sign in on the app's Setup page). No search key: this step never searches.
import { jsonSchema, streamText, tool } from 'ai';
import { chatModel, needChat, thinking } from '../../lib/ai.ts';

const question = process.argv.slice(2).join(' ') || 'What is the newest Node.js LTS version?';
await needChat();
const { model } = await chatModel();

// The tool: a name, what it does, what to fill in. No `execute`: we only want to see what the LLM asks for.
const tools = {
  web_search: tool({
    description: 'Search the web. Returns the top 5 results.',
    inputSchema: jsonSchema<{ query: string }>({ type: 'object', properties: { query: { type: 'string', description: 'what to search for' } }, required: ['query'], additionalProperties: false }),
  }),
};

console.log(`Asked: “${question}”, with one tool it may ask for: web_search(query)\n`);
const result = streamText({ model, messages: [{ role: 'user', content: question }], tools, providerOptions: thinking() });
const calls = await result.toolCalls, text = await result.text;

if (calls.length) {
  console.log('The LLM did not answer. It wrote this request:\n');
  for (const c of calls) console.log(`  ${c.toolName}(${JSON.stringify(c.input)})`);
  console.log(`\nWhy it stopped: “${await result.finishReason}”. It's waiting for the result.`);
  console.log('The LLM ran nothing. Searching, and sending the results back, is your code\'s job: the next step does it.');
} else {
  console.log(`It answered from memory instead:\n${text}\n\n(It chose not to use the tool. Try a question about something recent.)`);
}
process.exit(0);
