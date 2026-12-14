// Chapter 6: an agent is an LLM in a loop, with tools.
//
//   1. Send the LLM the conversation so far, and the list of tools it may ask for.
//   2. It replies with an answer, or with a request: “run search_files with { query: … }”.
//   3. Your code runs that tool and adds what came back to the conversation.
//   4. Back to 1, until it answers, or runs out of steps.
//
// The LLM never runs anything itself. It writes text (a request is text too); this file does the running.
// The AI SDK can run this loop for you (streamText's `stopWhen`, as in step 01). It's written out here so the app can show every step.
import { jsonSchema, streamText, tool, type ModelMessage, type ToolSet } from 'ai';
import { chatModel, take, thinking } from './ai.ts';
import { record, since, type LlmCall } from './calls.ts';

/** A tool, as the course writes one: what the LLM is told about it, and what your code does when it's asked for.
 *  `run` returns two things: `forLlm`, the text added to the conversation, and `show`, the same result for the app to draw. */
export type Tool = {
  name: string;
  description: string;                              // the LLM reads this to decide when to use it
  input: Record<string, string>;                    // each field it must fill in, and what goes in it
  run: (input: Record<string, string>) => Promise<{ forLlm: string; show: unknown }>;
};

/** Everything that happens, in order, as it happens: the app draws a timeline from these. */
export type AgentEvent =
  | { type: 'start'; question: string; system: string; tools: { name: string; description: string; input: Record<string, string> }[]; maxSteps: number; model: string }
  | { type: 'step'; step: number; messages: number }                      // the LLM is asked; `messages`: how long the conversation is now
  | { type: 'think'; step: number; text: string }                         // a summary of its thinking, if the model shares one
  | { type: 'call'; step: number; id: string; tool: string; input: Record<string, string> }
  | { type: 'result'; step: number; id: string; tool: string; show: unknown; error?: string; ms: number }
  | { type: 'text'; step: number; delta: string }                         // the answer, word by word
  | { type: 'llm'; step: number; ms: number; input: number; output: number; cached?: number } // cached: input tokens the provider reused (chapter 7)
  | { type: 'done'; text: string; steps: number; calls: number; ms: number; stopped: boolean };

const schemaOf = (t: Tool) => jsonSchema<Record<string, string>>({
  type: 'object', additionalProperties: false, required: Object.keys(t.input),
  properties: Object.fromEntries(Object.entries(t.input).map(([k, description]) => [k, { type: 'string', description }])),
});

/** Run the loop. `maxSteps`: how many times the LLM may be asked. On the last one it gets no tools, so it must answer
 *  with what it has: an agent that never stops would cost money forever.
 *  Chapter 7: `system` may be a function, built again before every step; `cacheKey` asks the provider to reuse
 *  the start of a prompt it has seen (its prompt cache). */
export async function runAgent(o: { system: string | ((step: number) => string); question: string; tools: Tool[]; maxSteps?: number; onEvent?: (e: AgentEvent) => void; title?: string; cacheKey?: string }) {
  const { question, tools, maxSteps = 6, onEvent = () => {}, cacheKey } = o;
  const systemAt = (step: number) => (typeof o.system === 'function' ? o.system(step) : o.system);
  const system = systemAt(1);
  const started = performance.now();
  const { model, account } = await chatModel(); // one account for the whole run: its thinking goes back to it, encrypted
  onEvent({ type: 'start', question, system, tools: tools.map(({ name, description, input }) => ({ name, description, input })), maxSteps, model: model.modelId });

  const messages: ModelMessage[] = [{ role: 'user', content: question }];
  let calls = 0, text = '';
  for (let step = 1; step <= maxSteps; step++) {
    const last = step === maxSteps, system = systemAt(step);
    // The tools, in the AI SDK's shape. `execute` is your code: the SDK calls it when the LLM asks for the tool.
    const toolSet: ToolSet = Object.fromEntries(tools.map(t => [t.name, tool({
      description: t.description, inputSchema: schemaOf(t),
      execute: async (input, { toolCallId }) => {
        const t0 = performance.now();
        try {
          const r = await t.run(input);
          onEvent({ type: 'result', step, id: toolCallId, tool: t.name, show: r.show, ms: since(t0) });
          return r.forLlm;
        } catch (e) {
          // A tool that fails tells the LLM why, like any result: it can try something else.
          const error = (e as Error).message;
          onEvent({ type: 'result', step, id: toolCallId, tool: t.name, show: null, error, ms: since(t0) });
          return `Error: ${error}`;
        }
      },
    })]));

    onEvent({ type: 'step', step, messages: messages.length });
    const t = performance.now();
    const call = record<LlmCall>({ kind: 'llm', title: `Agent, step ${step}`, model: model.modelId, url: 'chatgpt.aisubs/v1/responses', account, system,
      messages: messages.map(m => ({ role: m.role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) })), tools: tools.map(x => x.name), state: 'running', reasoning: '', text: '', ms: 0 });
    const result = streamText({
      model, system, messages, tools: toolSet, maxRetries: 1,
      providerOptions: cacheKey ? { openai: { ...thinking().openai, promptCacheKey: cacheKey } } : thinking(),
      ...(last ? { toolChoice: 'none' as const } : {}), // the last step: answer now
    });
    let thought = '';
    for await (const p of result.fullStream) {
      take(p, call, t);
      if (p.type === 'reasoning-delta') thought += p.text;
      else if (p.type === 'reasoning-end' && thought.trim()) { onEvent({ type: 'think', step, text: thought.trim() }); thought = ''; }
      else if (p.type === 'tool-call') { calls++; onEvent({ type: 'call', step, id: p.toolCallId, tool: p.toolName, input: p.input as Record<string, string> }); }
      else if (p.type === 'text-delta') onEvent({ type: 'text', step, delta: p.text });
    }
    const u = await result.usage;
    call.state = 'done'; call.ms = since(t);
    onEvent({ type: 'llm', step, ms: call.ms, input: u.inputTokens ?? 0, output: u.outputTokens ?? 0, cached: u.inputTokenDetails?.cacheReadTokens ?? 0 });

    // What the LLM said (its request, or its answer) and what the tools gave back join the conversation.
    messages.push(...(await result.response).messages);
    if ((await result.toolCalls).length === 0) { text = await result.text; break; }
  }
  const done = { text, steps: messages.filter(m => m.role === 'assistant').length, calls, ms: since(started), stopped: !text };
  onEvent({ type: 'done', ...done });
  return { ...done, messages };
}
