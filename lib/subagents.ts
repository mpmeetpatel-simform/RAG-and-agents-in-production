// Chapter 7: SimAI v5, a main agent with subagents. A subagent is just a tool whose code runs another agent.
//
//   ask_helper({ task })  →  runAgent(the task, with search_files)  →  only its short answer comes back
//
// The helper starts blank: it sees the task the main agent wrote, nothing else of the conversation.
// Its searches, and every page they return, stay in its own conversation. The main agent's stays small.
//
// Three rules, from chapter 5 and from how real agent apps do it:
//   same keys     a helper searches as the person asking, like every tool (the keys come from the login)
//   fewer tools   a helper gets search_files only: never ask_helper, so helpers can't start helpers
//   one number    every page any helper finds gets one number for the whole run, so the answer can cite it
//
// Its own data: Postgres schema ch07. Chapter 6's files plus every department's leads (data/docs/departments).
import { runAgent, type AgentEvent, type Tool } from './agent.ts';
import { keysOf, people, type Person } from './access.ts';
import { RULES, TODAY, filesTool, instructions, searchFiles } from './agentic.ts';
import { sql } from './db.ts';
import { fillPostgres, type Found } from './guard.ts';
import { askedBy } from './prompt.ts';
import { CH7 } from './space.ts';

export const SCHEMA = CH7.id; // ch07
export { TODAY };
export const ARJUNS_QUESTION = 'Who is off next week? Go through every department: its head and its leads.';

/** The answer key: who is off 15–19 June, department by department (data/docs/peoplehub, data/docs/departments). */
export const OFF: { department: string; people: string[] }[] = [
  { department: 'Engineering', people: ['Ravi Kumar', 'Jonas Weber'] },
  { department: 'Sales', people: ['Mia Jansen', 'Kenji Ito'] },
  { department: 'Support', people: ['Leo Costa', 'Grace Mensah'] },
  { department: 'HR', people: ['Tom Becker'] },
  { department: 'Finance', people: [] },
  { department: 'IT', people: ['Nina Petrova'] },
  { department: 'Legal', people: [] },
];
/** Off the week before or after: an answer that names them as off next week read a date wrong. */
export const NEAR_MISSES = ['Marta Nowak', 'David Cohen', 'Fatima Khan'];

/** The 15 pages a full answer needs: each department's leads (7), and the leave of each person who is off (8).
 *  Everyone else has no section about next week, so finding these is what it takes. */
export const NEEDED: { label: string; path: string; heading: string }[] = [
  { label: 'Engineering’s leads', path: 'engineering/leads.md', heading: 'Sam Okafor' },
  ...OFF.slice(1).map(d => ({ label: `${d.department}’s leads`, path: 'departments/who-leads-what.md', heading: d.department })),
  ...OFF.flatMap(d => d.people).map(name => ({ label: `${name.split(' ')[0]}’s leave`, path: 'peoplehub/approved-leave-2026.md', heading: name })),
];
export const covers = (h: { path: string; heading: string }) =>
  NEEDED.filter(n => n.path === h.path && h.heading.split(' › ').at(-1)!.startsWith(n.heading)).map(n => n.label);

/** Of the people who are off, the ones the answer names. */
export const named = (text: string) => OFF.flatMap(d => d.people).filter(name => text.includes(name.split(' ')[0]!));

export const index = () => fillPostgres(undefined, 7);
export const count = () => sql.unsafe(`select count(*)::int as n from ${SCHEMA}.chunks`).then(r => r[0]!.n as number, () => null);
export const reset = () => sql.unsafe(`drop schema if exists ${SCHEMA} cascade`);
export const person = (id: string) => people(7).find(p => p.id === id);
export const people7 = () => people(7).map(({ id, name, team, keys }) => ({ id, name, team, keys }));
export const search7 = (query: string, keys: string[]) => searchFiles(query, keys, SCHEMA);

/** What a helper is told. Chapter 6's rules, plus: it works for another agent, not for a person. */
export const HELPER_RULES = `${RULES}
- You do one part of a bigger question, for another agent. It sees only your answer: none of your searches.
- Look up everything your task needs yourself, even what the task says is unknown.
- Report every fact you found, short, with the [n] after it, and say plainly what you could not find.
- Today is ${TODAY}.`;

/** What the main agent is told. It never searches itself: its one tool is ask_helper. */
export const MAIN_RULES = `You answer questions from Simform employees, from Simform's files, through helpers.
- Your one tool is ask_helper. It gives one task to a helper: an agent that searches the files the person asking may open.
- A helper does one small job: one list, one department, one person or one thing. Never give one helper the whole question.
- First, if you need it, ask one helper for the list to split by, and only the list (like the names of the departments).
  Then give every item on that list to its own helper, all at once: several ask_helper requests in the same reply.
  They run at the same time. One helper per reply wastes your steps: you have only a few.
- Don't answer until every item on the list has had its own helper.
- A helper sees nothing of this conversation. Write each task so it stands alone: who, what to find, which dates.
- Let each helper look up what its own part needs (like who leads its department). Pass on what was found, never a gap or a guess.
- Answer ONLY from what the helpers report. Keep their page numbers, like [4], as they are.
- If a helper could not find something, say so plainly.
- Be short and direct.`;
export const mainInstructions = (who: Pick<Person, 'name' | 'team'>) => `${MAIN_RULES}\n- Today is ${TODAY}.${askedBy(who)}`;

/** The new tool: a subagent. Its code runs the same loop as SimAI v4, with search_files only, as the same person. */
export function helperTool(keys: string[], pages: Found[], onEvent: (e: AgentEvent) => void): Tool {
  return {
    name: 'ask_helper',
    description: 'Give one part of the question to a helper agent. It sees only this task, searches Simform\'s files itself, and returns a short report.',
    input: { task: 'everything the helper needs: who, what to find, which dates. It sees nothing else.' },
    run: async ({ task }, call) => {
      const r = await runAgent({
        system: HELPER_RULES, question: task!,
        tools: [filesTool(keys, pages, SCHEMA, covers)],                 // fewer tools: no ask_helper. Same keys.
        maxSteps: 6,
        onEvent: event => onEvent({ type: 'sub', id: call.id, event }), // so the app can draw its run under this call
      });
      const report = r.text || 'The helper ran out of steps before it could answer.';
      return { forLlm: report, show: { report, steps: r.steps, calls: r.calls, ms: r.ms } };
    },
  };
}

/** SimAI v5: the main agent, with one tool: ask_helper. Its helpers have search_files. */
export async function team(question: string, who: Person, o: { maxSteps?: number; onEvent?: (e: AgentEvent) => void } = {}) {
  const keys = keysOf(who.id)!, pages: Found[] = [], onEvent = o.onEvent ?? (() => {});
  const run = await runAgent({ system: mainInstructions(who), question, tools: [helperTool(keys, pages, onEvent)], maxSteps: o.maxSteps ?? 6, onEvent });
  return { ...run, pages };
}

/** SimAI v4 on chapter 7's files: one agent does every search itself. */
export async function alone(question: string, who: Person, o: { maxSteps?: number; onEvent?: (e: AgentEvent) => void } = {}) {
  const keys = keysOf(who.id)!, pages: Found[] = [];
  const run = await runAgent({ system: instructions(who), question, tools: [filesTool(keys, pages, SCHEMA, covers)], maxSteps: o.maxSteps ?? 6, onEvent: o.onEvent });
  return { ...run, pages };
}

/** What a run cost, counted from its events: every LLM call, the main agent's and each helper's. */
export function measure(events: AgentEvent[]) {
  let calls = 0, tokens = 0, mainLast = 0, helpers = 0;
  const walk = (e: AgentEvent, main: boolean) => {
    if (e.type === 'sub') return walk(e.event, false);
    if (e.type === 'llm') { calls++; tokens += e.input + e.output; if (main) mainLast = e.input; }
    if (e.type === 'start' && !main) helpers++;
  };
  for (const e of events) walk(e, true);
  return { calls, tokens, mainLast, helpers };
}
