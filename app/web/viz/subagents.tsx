// Chapter 7: subagents. One question runs through it: Arjun asks “Who is off next week? Go through every department: its head and its leads.”
//   errands          the 33 lookups, played out: one agent, helpers one per step, helpers all at once (illustration)
//   subagent-code    chapter 6's agent with its tool swapped for one whose code runs another agent (the AI SDK, shortened)
//   team-run v4|v5   the real thing, live, as Arjun or Aman
//   the-task         a helper sees only its task: two tasks for the IT helper, and what each brought back (illustration)
//   cost             v4 vs v5 on Arjun's question and on a one-lookup question (one of our runs each)
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Needed, Timeline, useAgent } from '../pg6.tsx';
import { Measures, useInfo7 } from '../pg7.tsx';
import { GrowingCode, type CodeLine } from './agents.tsx';
import { Bubble, ErrorNote, Kind, Label, Seg, useTicker, Walk } from './kit.tsx';

const NOT_INDEXED = 'Postgres and the Embedder (and press Index in Playground → 7 · Subagents)';
const ARJUN = 'Who is off next week? Go through every department: its head and its leads.';

// ================================================================ 1. the errands: 33 lookups, three ways
// Each department: its head first, then its leads; true = off next week (the answer key in lib/subagents.ts).
const DEPTS: [string, [string, boolean?][]][] = [
  ['Engineering', [['Sam'], ['Ravi', true], ['Ana'], ['Jonas', true], ['Hana'], ['Marta']]],
  ['Sales', [['Mia', true], ['Omar'], ['Julia'], ['Kenji', true]]],
  ['Support', [['Leo', true], ['Grace', true], ['Pablo'], ['Ines']]],
  ['HR', [['Priya'], ['Fatima'], ['Tom', true]]],
  ['Finance', [['Lena'], ['Elena'], ['David']]],
  ['IT', [['Tomás'], ['Nina', true], ['Arash']]],
  ['Legal', [['Noor'], ['Sofia']]],
];
const OFF_TOTAL = DEPTS.flatMap(([, p]) => p).filter(p => p[1]).length; // 8
const MAX_STEPS = 6;
type Mode = 'one' | 'line' | 'team';
type Plan = { at: Map<string, number>; steps: number[]; lanes: [number, number, number][]; end: number; out: boolean };
const lookups = (d: number) => [`${d}:leads`, ...DEPTS[d]![1].map((_, i) => `${d}:${i}`)];
const GAP = 0.35; // time between two searches of one helper

/** When each lookup happens, in each mode: `at` maps a lookup to its time, `lanes` are [department, start, end] of each helper. */
function plan(mode: Mode): Plan {
  const at = new Map<string, number>();
  if (mode === 'one') { // one agent: 10 searches in its 6 steps (one of our runs), then out of steps
    const per = [1, 2, 2, 2, 2, 1];
    const all = DEPTS.flatMap((_, d) => lookups(d));
    let k = 0;
    per.forEach((n, s) => { for (let j = 0; j < n; j++) at.set(all[k++]!, s + (j + 1) / (n + 1)); });
    return { at, steps: per.map((_, s) => s), lanes: [], end: MAX_STEPS, out: true };
  }
  at.set('list', 0.5);
  const steps = [0], lanes: [number, number, number][] = [];
  let t = 1;
  if (mode === 'team') { // every department's helper in one reply: they run at the same time
    steps.push(1);
    DEPTS.forEach((_, d) => { const l = lookups(d); l.forEach((k, i) => at.set(k, 1 + (i + 1) * GAP)); lanes.push([d, 1, 1 + (l.length + 1) * GAP]); });
    t = Math.max(...lanes.map(l => l[2]));
    steps.push(t);
    return { at, steps, lanes, end: t + 1, out: false };
  }
  for (let d = 0; d < MAX_STEPS - 1; d++) { // one helper per reply: five departments, then out of steps
    steps.push(t);
    const l = lookups(d);
    l.forEach((k, i) => at.set(k, t + (i + 1) * GAP));
    lanes.push([d, t, t + (l.length + 1) * GAP]);
    t += (l.length + 1) * GAP;
  }
  return { at, steps, lanes, end: t, out: true };
}

function Chip({ name, state, head }: { name: string; state: 'wait' | 'no' | 'off'; head?: boolean }) {
  const style = state === 'off' ? { background: 'var(--foreground)', color: 'var(--background)', borderColor: 'var(--foreground)' }
    : state === 'no' ? {} : { borderStyle: 'dashed', color: 'var(--muted-foreground)', opacity: 0.6 };
  return <span className={`card ${state !== 'wait' ? 'rise' : ''}`} style={{ padding: '1px 8px', fontSize: 12, fontWeight: head ? 600 : 400, ...style }}>{name}</span>;
}
const Lane = ({ on, done, none }: { on: boolean; done: boolean; none?: boolean }) =>
  <span className="mono" style={{ fontSize: 10.5, padding: '1px 5px', borderRadius: 4, textAlign: 'center', border: '1px solid var(--border-strong)', opacity: on || done || none ? 1 : 0.35,
    ...(on ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{none ? '✗ skipped' : done ? 'report ✓' : 'helper'}</span>;
const Stat = ({ k, v, big }: { k: string; v: string; big?: boolean }) =>
  <div style={{ display: 'grid', gap: 2 }}><Label>{k}</Label><b className="mono" style={{ fontSize: big ? 22 : 16 }}>{v}</b></div>;
const ROW = { display: 'grid', gridTemplateColumns: '84px 72px 1fr', gap: 8, alignItems: 'center', fontSize: 12 } as const;

export function Errands() {
  const [mode, setMode] = useState<Mode>('one');
  const [t, setT] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const p = plan(mode);
  useTicker(playing, dt => setT(x => { const n = x + dt * 1.1; if (n >= p.end) { setPlaying(false); return p.end; } return n; }));
  const done = t >= p.end;
  const seen = (k: string) => (p.at.get(k) ?? Infinity) <= t;
  const searches = [...p.at.values()].filter(v => v <= t).length;
  const stepsUsed = p.steps.filter(s => s <= t).length;
  const found = DEPTS.reduce((n, [, ps], d) => n + ps.filter((x, i) => x[1] && seen(`${d}:${i}`)).length, 0);
  const pick = (m: Mode) => { setMode(m); setT(-1); setPlaying(false); };
  const go = () => { if (done || t < 0) { setT(0); setPlaying(true); } else setPlaying(x => !x); };
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 170px', gap: 20 }}>
        <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
          <Bubble>{ARJUN}</Bubble>
          {mode !== 'one' && <div style={ROW}>
            <span className="muted">Departments?</span><Lane on={t >= 0 && t < 1} done={t >= 1} />
            <span>{seen('list') ? <Chip name="7 departments" state="no" /> : <Chip name="?" state="wait" />}</span>
          </div>}
          {DEPTS.map(([dept, people], d) => {
            const lane = p.lanes.find(l => l[0] === d), leads = seen(`${d}:leads`);
            return (
              <div key={dept} style={ROW}>
                <span className="muted">{dept}</span>
                {mode === 'one' ? <span /> : <Lane on={!!lane && t >= lane[1] && t < lane[2]} done={!!lane && t >= lane[2]} none={!lane && done} />}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                  {people.map(([name, off], i) => {
                    const s = seen(`${d}:${i}`) ? (off ? 'off' : 'no') : 'wait';
                    return <Chip key={name} name={leads || s !== 'wait' ? name : '?'} state={s} head={i === 0} />;
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          <div style={{ display: 'grid', gap: 5 }}>
            <Label>{mode === 'one' ? 'Agent steps' : 'Main agent steps'}</Label>
            <div style={{ display: 'flex', gap: 4 }}>
              {Array.from({ length: MAX_STEPS }, (_, i) => <span key={i} style={{ flex: 1, height: 14, borderRadius: 3, border: '1px solid var(--border-strong)', background: i < stepsUsed ? 'var(--foreground)' : 'transparent', transition: 'background .2s' }} />)}
            </div>
            <span className="mono" style={{ fontSize: 12 }}>{stepsUsed} / {MAX_STEPS}</span>
          </div>
          <Stat k="Searches" v={`${searches}`} />
          <Stat k="Off, found" v={`${found} / ${OFF_TOTAL}`} big />
          {done && <b className="rise" style={{ fontSize: 13 }}>{p.out ? '✗ Out of steps' : '✓ Every department'}</b>}
        </div>
      </div>
      <div className="ctrl">
        <Seg value={mode} onChange={pick} options={[['one', 'One agent'], ['line', 'Helpers, one per step'], ['team', 'Helpers, all at once']]} />
        <button className="btn default sm" onClick={go}>{done ? <><RotateCcw />Again</> : playing ? <><Pause />Pause</> : <><Play />{t > 0 ? 'Continue' : 'Run'}</>}</button>
      </div>
      <div className="cap"><Kind k="illustration" />the shape of our real runs; who is off is the real answer key. Filled = off next week.</div>
    </div>
  );
}

// ================================================================ 2. what a subagent is: the code
const CODE: CodeLine[] = [ // chapter 6's agent until step 1 swaps its tool
  [0, 'const result = streamText({'],
  [0, '  model,'],
  [4, '  system: `One helper per department, all at once.`,', "  system: `Answer from Simform's files, with [n].`,"],
  [0, '  tools: {'],
  [1, '    ask_helper: tool({', '    search_files: tool({'],
  [1, "      description: 'Give one part to a helper agent.',", "      description: \"Search Simform's files. Top 5 pages.\","],
  [1, '      inputSchema: z.object({ task: z.string() }),', '      inputSchema: z.object({ query: z.string() }),'],
  [1, '      execute: async ({ task }) => {', '      execute: ({ query }) => searchFiles(query, keysOf(login)),'],
  [2, '        const helper = streamText({  // another agent'],
  [2, '          model,'],
  [2, '          tools: { search_files },  // no ask_helper'],
  [2, '          stopWhen: isStepCount(6),'],
  [2, '          prompt: task,             // all it knows'],
  [2, '        });'],
  [3, '        return await helper.text;   // only its answer'],
  [1, '      },'],
  [0, '    }),'],
  [0, '  },'],
  [0, '  stopWhen: isLoopFinished(),'],
  [0, '  prompt: question,'],
  [0, '});'],
];

/** The agents as boxes, growing with the code: what each one has and sees. */
function Picture({ at }: { at: number }) {
  const box = (on: boolean, children: ReactNode, key?: number) => <div key={key} className="card" style={{ padding: '8px 10px', display: 'grid', gap: 3, fontSize: 12, opacity: on ? 1 : 0.25, transition: 'opacity .3s' }}>{children}</div>;
  const n = at >= 4 ? 7 : 1;
  return (
    <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
      {box(true, <><b>{at >= 1 ? 'Main agent' : 'Agent'}</b><span className="mono muted">{at >= 1 ? 'ask_helper' : 'search_files'}</span>
        {at >= 3 && <span className="rise">reads: {n === 7 ? '7 answers' : '1 answer'}</span>}</>)}
      <span className="mono muted" style={{ textAlign: 'center', opacity: at >= 2 ? 1 : 0.2 }}>↓ task{at >= 3 && '   ↑ answer'}</span>
      <div style={{ display: 'grid', gridTemplateColumns: n === 7 ? 'repeat(7, 1fr)' : '1fr', gap: 4 }}>
        {Array.from({ length: n }, (_, i) => box(at >= 2, n === 7 ? <b className="rise" style={{ textAlign: 'center' }}>{i + 1}</b>
          : <><b>Helper</b><span className="mono muted">search_files</span><span>sees: the task</span><span>keys: the login's</span></>, i))}
      </div>
      {at >= 4 && <span className="mono muted rise" style={{ textAlign: 'center', fontSize: 11 }}>at the same time</span>}
    </div>
  );
}

export function SubagentCode() {
  const [at, setAt] = useState(0);
  const say: ReactNode[] = [
    <>Chapter 6's agent: <b>one tool</b>.</>,
    <>Swap the tool: <b>ask_helper</b>, input: a <b>task</b>.</>,
    <>Its code runs <b>another agent</b>. It gets only the task.</>,
    <>Only its <b>answer</b> comes back.</>,
    <><b>Seven at once</b>: SimAI v5.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />the AI SDK, shortened. Step 02 runs it; lib/subagents.ts is the full version.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        <GrowingCode lines={CODE} at={at} />
        <Picture at={at} />
      </div>
    </Walk>
  );
}

// ================================================================ 3. v4 or v5 on Arjun's question, live
export function TeamRun({ arg = 'v5' }: { arg?: string }) {
  const { info } = useInfo7();
  const a = useAgent();
  const mode = arg === 'v4' ? 'v4' : 'v5';
  const [who, setWho] = useState<'arjun' | 'aman'>('arjun');
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.7fr) minmax(0, 1fr)', gap: 20, minHeight: 260 }}>
        <div style={{ minWidth: 0 }}>
          {a.run.error ? <ErrorNote error={a.run.error} what={NOT_INDEXED} />
            : a.run.start || a.busy ? <Timeline run={a.run} busy={a.busy} compact />
            : <Bubble>{info?.question ?? ARJUN}</Bubble>}
        </div>
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          {info && a.run.start && <Measures run={a.run} info={info} />}
          {info && <Needed needed={info.needed} run={a.run} />}
        </div>
      </div>
      <div className="ctrl">
        {mode === 'v5' && <Seg value={who} onChange={setWho} options={[['arjun', 'Arjun · manager key'], ['aman', 'Aman · no manager key']]} />}
        <button className="btn default sm" onClick={() => a.go('/api/ch7/run', { question: info?.question, as: who, mode, maxSteps: 6 })} disabled={a.busy || !info?.chunks}><Play />Run SimAI {mode}</button>
      </div>
      <div className="cap"><Kind k="computed" />live: real searches in Postgres as {who === 'arjun' ? 'Arjun' : 'Aman'}, ChatGPT's choices now.{mode === 'v5' ? ' Open a helper to see its own run.' : ''}</div>
    </div>
  );
}

// ================================================================ 4. a helper sees only its task
const TASKS = {
  gap: {
    task: 'Find who in IT is off next week (15–19 June). No leads were found for IT.',
    searches: ['IT department off next week', 'approved leave 15 June 2026', 'leave 19 June 2026'],
    report: [['Tom Becker', '15–19 June', false], ['Nina Petrova', '19 June', true]] as [string, string, boolean][],
    verdict: '✗ Tom leads in HR, not IT',
  },
  own: {
    task: 'Find the head and every lead of IT, then whether each one is off next week (15–19 June).',
    searches: ['who leads IT', 'Tomás Ruiz leave', 'Nina Petrova leave', 'Arash Karimi leave'],
    report: [['Tomás Ruiz', 'not off', true], ['Nina Petrova', '19 June', true], ['Arash Karimi', '6–10 July', true]] as [string, string, boolean][],
    verdict: '✓ Right',
  },
};
export function TheTask() {
  const [k, setK] = useState<keyof typeof TASKS>('gap');
  const x = TASKS[k];
  return (
    <div className="figure">
      <div className="stage" key={k} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 16, minHeight: 170 }}>
        <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}><Label>Main agent → task</Label><div className="card rise mono" style={{ fontSize: 12 }}>{x.task}</div></div>
        <div style={{ display: 'grid', gap: 4, alignContent: 'start' }}><Label>IT helper searches</Label>
          {x.searches.map((s, i) => <span key={s} className="mono rise" style={{ fontSize: 11.5, animationDelay: `${300 + i * 200}ms` }}>search_files(“{s}”)</span>)}</div>
        <div style={{ display: 'grid', gap: 4, alignContent: 'start' }}><Label>Answer → main agent</Label>
          {x.report.map(([n, when, ok], i) => <div key={n} className="card rise" style={{ padding: '3px 8px', fontSize: 12, animationDelay: `${1200 + i * 200}ms`, ...(ok ? {} : { borderColor: 'var(--foreground)', textDecoration: 'line-through' }) }}><b>{n}</b> <span className="muted">{when}</span></div>)}
          <b className="rise" style={{ fontSize: 13, animationDelay: '1.8s' }}>{x.verdict}</b>
        </div>
      </div>
      <div className="ctrl"><Seg value={k} onChange={setK} options={[['gap', 'Task passes on a gap'], ['own', 'Task: look it up yourself']]} /></div>
      <div className="cap"><Kind k="illustration" />the shape of one of our runs, before and after one line in the main agent's instructions.</div>
    </div>
  );
}

// ================================================================ 5. what it costs: one of our runs each
type Cost = { named: [number, number] | null; calls: number; tokens: number; main: number; s: number };
const COSTS: Record<'arjun' | 'one', { q: string; v4: Cost; v5: Cost }> = {
  arjun: { q: ARJUN, v4: { named: [3, 8], calls: 6, tokens: 6939, main: 1797, s: 16 }, v5: { named: [8, 8], calls: 45, tokens: 49348, main: 2326, s: 56 } },
  one: { q: 'When does release 4.2 go live?', v4: { named: null, calls: 2, tokens: 1115, main: 626, s: 4 }, v5: { named: null, calls: 4, tokens: 2237, main: 598, s: 9 } },
};
const ROWS: [string, string, (c: Cost) => number, (c: Cost) => string, boolean][] = [ // name, what it measures (hover), value, label, more is better
  ['Right answer', 'Of the 8 people who are off, how many the answer names. One lookup: the right date.', c => c.named ? c.named[0] / c.named[1] : 1, c => c.named ? `${c.named[0]} / ${c.named[1]}` : '✓', true],
  ['LLM calls', 'Every time an LLM was asked: the main agent and every helper.', c => c.calls, c => String(c.calls), false],
  ['Tokens', 'Read and written, all calls together: the bill.', c => c.tokens, c => c.tokens.toLocaleString('en'), false],
  ['Main agent read', 'Tokens in the main agent’s last call. v5: answers, not pages.', c => c.main, c => c.main.toLocaleString('en'), false],
  ['Seconds', 'From the question to the answer.', c => c.s, c => String(c.s), false],
];
export function Cost() {
  const [q, setQ] = useState<'arjun' | 'one'>('arjun');
  const { v4, v5 } = COSTS[q];
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 12 }}>
        <Bubble>{COSTS[q].q}</Bubble>
        <div style={{ display: 'grid', gridTemplateColumns: '120px 26px minmax(0, 1fr) 84px', gap: '4px 10px', alignItems: 'center', fontSize: 12.5 }}>
          {ROWS.map(([name, hover, val, label, better]) => {
            const a = val(v4), b = val(v5), max = Math.max(a, b) || 1, times = better ? 0 : b / a;
            return [
              <span key={name} title={hover} style={{ gridRow: 'span 2', cursor: 'help', borderBottom: '1px dotted var(--border-strong)', justifySelf: 'start' }}>{name}</span>,
              ...([['v4', v4, a], ['v5', v5, b]] as const).flatMap(([v, c, n]) => [
                <span key={`${name}${v}`} className="mono muted" style={{ fontSize: 11 }}>{v}</span>,
                <div key={`${name}${v}b`} style={{ height: 12, borderRadius: 3, background: 'var(--muted)' }}><div style={{ height: '100%', width: `${(n / max) * 100}%`, borderRadius: 3, background: v === 'v5' ? 'var(--foreground)' : 'var(--muted-foreground)', transition: 'width .5s' }} /></div>,
                <b key={`${name}${v}n`} className="mono" style={{ fontSize: 12 }}>{label(c)}{v === 'v5' && times >= 1.5 ? <span className="muted" style={{ fontWeight: 400 }}> ×{times.toFixed(times < 3 ? 1 : 0)}</span> : ''}</b>,
              ]),
            ];
          })}
        </div>
      </div>
      <div className="ctrl"><Seg value={q} onChange={setQ} options={[['arjun', 'Arjun’s question · 33 lookups'], ['one', 'One lookup']]} /></div>
      <div className="cap"><Kind k="computed" />one of our runs each, as Arjun (step 04). Hover a row name for what it measures.</div>
    </div>
  );
}
