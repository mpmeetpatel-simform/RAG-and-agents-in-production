// Playground, chapter 6: two tabs.
//   Web agent       the smallest agent: an LLM, two tools (search the web with TinyFish, read a page), a loop
//   Agentic RAG     SimAI v4: the same loop with one tool, search_files, run as the person logged in (Postgres schema ch06)
// Both draw the run as it happens (the timeline): each time the LLM is asked, what it asked for, what came back, the answer.
// The lesson's visuals (viz/agents.tsx) use the same pieces.
import { ChevronDown, ChevronRight, LoaderCircle, Square } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Field, Intro, More, postLines, Range, Seg, Tries, TryThis } from './viz/kit.tsx';

// ------------------------------------------------------------------ the run: events streamed from the server (lib/agent.ts)

type ToolInfo = { name: string; description: string; input: Record<string, string> };
export type Page = { n: number; path: string; title: string; heading: string; content: string; score?: number; covers?: string[] };
type WebHit = { title: string; url: string; snippet: string; site: string; date?: string };
type Ev =
  | { type: 'start'; question: string; system: string; tools: ToolInfo[]; maxSteps: number; model: string }
  | { type: 'step'; step: number; messages: number }
  | { type: 'think'; step: number; text: string }
  | { type: 'call'; step: number; id: string; tool: string; input: Record<string, string>; by?: 'code' }
  | { type: 'result'; step: number; id: string; tool: string; show: unknown; error?: string; ms: number }
  | { type: 'text'; step: number; delta: string }
  | { type: 'llm'; step: number; ms: number; input: number; output: number; cached?: number }
  | { type: 'done'; text: string; steps: number; calls: number; ms: number; stopped: boolean }
  | { type: 'pages'; pages: Page[] }
  | { type: 'sub'; id: string; event: Ev }          // chapter 7: an event from the helper that call `id` started
  | { type: 'error'; error: string };

export type Call = { id: string; tool: string; input: Record<string, string>; by?: 'code'; show?: unknown; error?: string; ms?: number; sub?: Run };
export type Turn = { step: number; messages: number; think: string[]; calls: Call[]; text: string; ms?: number; tokens?: [number, number, number] };
export type Run = { start?: Extract<Ev, { type: 'start' }>; code: Call[]; turns: Turn[]; done?: Extract<Ev, { type: 'done' }>; error?: string };

/** Fold the events into what the timeline draws: the code's own calls (SimAI v3), then one turn per time the LLM was asked.
 *  A helper's events (chapter 7) are folded the same way, into the call that started it. */
function fold(events: Ev[]): Run {
  const run: Run = { code: [], turns: [] }, subs: Record<string, Ev[]> = {};
  const turn = (step: number) => run.turns.find(t => t.step === step);
  const findCall = (id: string) => [...run.code, ...run.turns.flatMap(t => t.calls)].find(c => c.id === id);
  for (const e of events) {
    if (e.type === 'start') run.start = e;
    else if (e.type === 'step') run.turns.push({ step: e.step, messages: e.messages, think: [], calls: [], text: '' });
    else if (e.type === 'think') turn(e.step)?.think.push(e.text);
    else if (e.type === 'call') (e.by === 'code' ? run.code : turn(e.step)?.calls)?.push({ id: e.id, tool: e.tool, input: e.input, by: e.by });
    else if (e.type === 'result') Object.assign(findCall(e.id) ?? {}, { show: e.show, error: e.error, ms: e.ms });
    else if (e.type === 'text') { const t = turn(e.step); if (t) t.text += e.delta; }
    else if (e.type === 'llm') Object.assign(turn(e.step) ?? {}, { ms: e.ms, tokens: [e.input, e.output, e.cached ?? 0] });
    else if (e.type === 'done') run.done = e;
    else if (e.type === 'error') run.error = e.error;
    else if (e.type === 'sub') (subs[e.id] ??= []).push(e.event);
  }
  for (const c of run.turns.flatMap(t => t.calls)) if (subs[c.id]) c.sub = fold(subs[c.id]!);
  return run;
}

/** Every tool call in a run, the helpers' own included. */
export const allCalls = (run: Run): Call[] => [...run.code, ...run.turns.flatMap(t => t.calls)].flatMap(c => [c, ...(c.sub ? allCalls(c.sub) : [])]);

/** POST, then read the answer line by line as the server writes it. */
export function useAgent() {
  const [events, setEvents] = useState<Ev[]>([]);
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  async function go(url: string, body: unknown) {
    stop.current?.abort();
    const ctl = (stop.current = new AbortController());
    setEvents([]); setBusy(true);
    try {
      await postLines<Ev>(url, body, ctl.signal, got => setEvents(prev => [...prev, ...got]));
    } catch (e) {
      if (!ctl.signal.aborted) setEvents(prev => [...prev, { type: 'error', error: (e as Error).message }]);
    }
    if (stop.current === ctl) setBusy(false);
  }
  const pages = events.find((e): e is Extract<Ev, { type: 'pages' }> => e.type === 'pages')?.pages ?? null;
  return { run: fold(events), pages, busy, go, stop: () => { stop.current?.abort(); setBusy(false); }, clear: () => setEvents([]) };
}

// ------------------------------------------------------------------ drawing it

const secs = (ms?: number) => (ms === undefined ? '' : `${(ms / 1000).toFixed(1)} s`);
const lastPart = (h: string) => h.split(' › ').at(-1);

/** The answer's own markup, kept small: **bold**, [3] page numbers, links. */
export function Rich({ text, onPage }: { text: string; onPage?: (n: number) => void }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[\d+\](?:\[\d+\])*|https?:\/\/[^\s)\]]+)/g);
  return <>{parts.map((p, i) => {
    if (/^\*\*/.test(p)) return <b key={i}>{p.slice(2, -2)}</b>;
    if (/^\[\d/.test(p)) return <Fragment key={i}>{[...p.matchAll(/\d+/g)].map(m =>
      <button key={m[0]} className="tok" style={{ fontSize: 10.5, padding: '0 4px', margin: '0 1px', cursor: onPage ? 'pointer' : 'default' }} onClick={() => onPage?.(Number(m[0]))}>{m[0]}</button>)}</Fragment>;
    if (/^https?:/.test(p)) return <a key={i} href={p} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>{p.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}</a>;
    return <Fragment key={i}>{p}</Fragment>;
  })}</>;
}

/** What one tool gave back. */
function Shown({ call, compact }: { call: Call; compact?: boolean }) {
  if (call.error) return <span className="muted">✗ {call.error}</span>;
  if (call.tool === 'ask_helper') return <Helper call={call} compact={compact} />;
  if (call.show === undefined) return <span className="muted"><LoaderCircle className="spin" size={12} /> running…</span>;
  if (call.tool === 'search_files') {
    const pages = call.show as Page[];
    if (!pages.length) return <span className="muted">nothing you may open</span>;
    return <div style={{ display: 'grid', gap: 2 }}>{pages.map(p =>
      <div key={`${p.n}${p.heading}`} className="pg5-hit" style={{ gridTemplateColumns: '22px minmax(0, 1fr) auto' }}>
        <span className="mono muted">[{p.n}]</span>
        <span title={p.content}>{p.title} <span className="muted">› {lastPart(p.heading)}</span></span>
        <span>{p.covers?.length ? <b>✓ {p.covers.join(', ')}</b> : null}</span>
      </div>)}</div>;
  }
  if (call.tool === 'web_search') {
    const hits = call.show as WebHit[];
    if (!hits.length) return <span className="muted">no results</span>;
    return <div style={{ display: 'grid', gap: compact ? 2 : 6 }}>{hits.map(h =>
      <div key={h.url} style={{ minWidth: 0 }}>
        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><a href={h.url} target="_blank" rel="noreferrer">{h.title}</a> <span className="muted">· {h.site}{h.date ? ` · ${h.date}` : ''}</span></div>
        {!compact && <div className="muted" style={{ fontSize: 12 }}>{h.snippet}</div>}
      </div>)}</div>;
  }
  if (call.tool === 'read_page') {
    const p = call.show as { url: string; title: string; chars: number; start: string };
    return <div><b>{p.title}</b> <span className="muted">· {p.chars.toLocaleString('en')} characters read</span>{!compact && <div className="muted" style={{ fontSize: 12 }}>{p.start}…</div>}</div>;
  }
  return <pre className="term">{JSON.stringify(call.show, null, 2)}</pre>;
}

/** Chapter 7: a helper. Its report (all the main agent gets back), and its own run, folded away. */
function Helper({ call, compact }: { call: Call; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const r = call.show as { report: string; calls: number; ms: number } | undefined;
  const searches = call.sub ? call.sub.turns.flatMap(t => t.calls).length : 0;
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <button className="btn ghost xs" style={{ justifySelf: 'start' }} onClick={() => setOpen(!open)}>{open ? <ChevronDown /> : <ChevronRight />}
        {r ? `Its own run: ${r.calls} search${r.calls === 1 ? '' : 'es'}, ${secs(r.ms)}` : <><LoaderCircle className="spin" size={12} /> working: {searches} search{searches === 1 ? '' : 'es'} so far</>}
      </button>
      {open && call.sub && <div style={{ paddingLeft: 12, borderLeft: '1px dashed var(--border-strong)' }}><Timeline run={call.sub} busy={!r} compact /></div>}
      {r && <div style={{ fontSize: 12.5, whiteSpace: 'pre-wrap' }}><span className="muted">reports back: </span>{compact ? r.report.slice(0, 220) + (r.report.length > 220 ? '…' : '') : <Rich text={r.report} />}</div>}
    </div>
  );
}

const Ask = ({ call }: { call: Call }) => <span className="mono" style={{ fontSize: 12 }}>
  <b>{call.tool}</b>({Object.entries(call.input).map(([k, v], i) => <span key={k}>{i ? ', ' : ''}<span className="muted">{k}:</span> “{v}”</span>)})</span>;

/** The run, step by step. `compact`: for the lesson's visuals (snippets and thinking left out). */
export function Timeline({ run, busy, compact, onPage }: { run: Run; busy: boolean; compact?: boolean; onPage?: (n: number) => void }) {
  const max = run.start?.maxSteps ?? 0;
  return (
    <div style={{ display: 'grid', gap: 0 }}>
      {run.code.map((c, i) => (
        <div key={c.id} className="pg5-step rise">
          <span className="n">{i + 1}</span>
          <div>
            <div className="pg5-row"><b>The code searches once</b><span className="muted">with the whole question, as it always does</span><span className="mono muted" style={{ marginLeft: 'auto', fontSize: 11 }}>{secs(c.ms)}</span></div>
            <Ask call={c} />
            <Shown call={c} compact={compact} />
          </div>
        </div>
      ))}
      {run.turns.map(t => {
        const answers = !t.calls.length && (t.text || t.ms !== undefined);
        const n = run.code.length + t.step;
        return (
          <div key={t.step} className="pg5-step rise">
            <span className="n">{n}</span>
            <div>
              <div className="pg5-row">
                <b>{run.code.length ? 'The LLM answers' : `The LLM is asked${max > 1 ? ` (step ${t.step} of at most ${max})` : ''}`}</b>
                {!compact && !run.code.length && <span className="muted">it reads the whole conversation: {t.messages} message{t.messages === 1 ? '' : 's'}</span>}
                <span className="mono muted" style={{ marginLeft: 'auto', fontSize: 11 }}>{t.tokens ? `${t.tokens[0].toLocaleString('en')} in${t.tokens[2] ? ` (${t.tokens[2].toLocaleString('en')} reused)` : ''} · ${t.tokens[1]} out · ` : ''}{secs(t.ms)}</span>
              </div>
              {!compact && t.think.map((x, i) => <div key={i} className="muted" style={{ fontSize: 12 }}><span style={{ fontStyle: 'italic' }}>thinking: </span><Rich text={x} /></div>)}
              {t.calls.map(c => (
                <div key={c.id} style={{ display: 'grid', gap: 4 }}>
                  <div className="pg5-row"><span className="muted">asks for</span><Ask call={c} /></div>
                  <div style={{ paddingLeft: 12, borderLeft: '1px solid var(--border)' }}>
                    <div className="muted" style={{ fontSize: 11.5, marginBottom: 2 }}>your code runs it{c.ms !== undefined ? ` · ${secs(c.ms)}` : ''} · the result goes back into the conversation</div>
                    <Shown call={c} compact={compact} />
                  </div>
                </div>
              ))}
              {answers && <div style={{ fontSize: 13.5, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{t.text ? <Rich text={t.text} onPage={onPage} /> : <span className="muted">…</span>}</div>}
              {!t.calls.length && !t.text && t.ms === undefined && <span className="muted"><LoaderCircle className="spin" size={12} /> deciding…</span>}
            </div>
          </div>
        );
      })}
      {run.error && <div className="pg5-step"><span className="n">✗</span><div className="err" style={{ whiteSpace: 'pre-wrap' }}>{run.error}</div></div>}
      {run.done && <div className="pg5-step"><span className="n">=</span><div>
        <b>{run.done.stopped ? 'Stopped: out of steps.' : run.code.length ? '1 search, then the answer.' : `${run.done.calls} tool call${run.done.calls === 1 ? '' : 's'}, ${run.done.steps} times asked, ${secs(run.done.ms)}.`}</b>
      </div></div>}
      {busy && !run.turns.length && !run.code.length && !run.error && <span className="muted pg5-row"><LoaderCircle className="spin" size={14} />Starting…</span>}
    </div>
  );
}

/** The pages a question needs (Sam's 7, Arjun's 15), ticked off as the run's searches bring them back, helpers' included. */
export function Needed({ needed, run }: { needed: { label: string }[]; run: Run }) {
  const got = new Set(allCalls(run).flatMap(c => (c.tool === 'search_files' && Array.isArray(c.show) ? (c.show as Page[]).flatMap(p => p.covers ?? []) : [])));
  return (
    <div style={{ display: 'grid', gap: 3, fontSize: 12.5 }}>
      <span className="muted" style={{ fontSize: 11.5 }}>Pages a full answer needs · found {got.size} of {needed.length}</span>
      {needed.map(n => <div key={n.label} style={{ display: 'flex', gap: 6, opacity: got.has(n.label) ? 1 : 0.5 }}><b style={{ width: 12 }}>{got.has(n.label) ? '✓' : '·'}</b>{n.label}</div>)}
    </div>
  );
}

/** What the LLM is told before the question: its instructions and its tools. */
function Told({ system, tools }: { system: string; tools: ToolInfo[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button className="btn ghost xs" onClick={() => setOpen(!open)}>{open ? <ChevronDown /> : <ChevronRight />}What the LLM is told, before the question</button>
      {open && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 6 }}>
        <div><div className="muted" style={{ fontSize: 11.5 }}>Instructions</div><pre className="term" style={{ whiteSpace: 'pre-wrap', fontSize: 11.5 }}>{system}</pre></div>
        <div><div className="muted" style={{ fontSize: 11.5 }}>Tools it may ask for</div><pre className="term" style={{ whiteSpace: 'pre-wrap', fontSize: 11.5 }}>{JSON.stringify(tools.map(t => ({ name: t.name, description: t.description, input: t.input })), null, 2)}</pre></div>
      </div>}
    </div>
  );
}

// ------------------------------------------------------------------ the two tabs

type Info = { people: { id: string; name: string; team: string; keys: string[] }[]; chunks: number | null; searchKey: boolean; today: string; question: string; needed: { label: string }[]; webSystem: string; webTools: ToolInfo[] };
export const useInfo6 = () => {
  const [info, setInfo] = useState<Info | null>(null);
  const load = () => fetch('/api/ch6').then(r => r.json()).then(setInfo, () => {});
  useEffect(() => { load(); }, []);
  return { info, load };
};

const WEB_QUESTIONS: [string, string][] = [
  ['Node.js LTS', 'What is the newest Node.js LTS version, and until when is it supported?'],
  ['PostgreSQL release', 'What changed in the latest PostgreSQL release?'],
  ['Vercel AI SDK', 'What is the latest major version of the Vercel AI SDK, and what is new in it?'],
];

export function WebAgentPlayground() {
  const { info } = useInfo6();
  const a = useAgent();
  const [question, setQuestion] = useState(WEB_QUESTIONS[0]![1]);
  const [maxSteps, setMaxSteps] = useState(6);
  const ask = (q = question) => a.go('/api/ch6/web', { question: q, maxSteps });
  return (
    <div className="pg5">
      <div className="pg5-top">
        <Intro title="The smallest agent">An LLM, two tools (search the web, read a page) and a loop. It answers from the open web, not from Simform’s files.</Intro>
        {info && !info.searchKey && <div className="note" style={{ margin: 0 }}>The web search needs a TinyFish key. Open <b>Setup → Web search → TinyFish</b> and paste one (free).</div>}
        <Field label="Question">
          <form className="pg5-row" onSubmit={e => { e.preventDefault(); ask(); }}>
            <input className="input" value={question} onChange={e => setQuestion(e.target.value)} style={{ flex: 1 }} />
            {a.busy ? <button className="btn outline sm" type="button" onClick={a.stop}><Square />Stop</button> : <button className="btn default sm" type="submit">Ask</button>}
          </form>
          <Tries items={WEB_QUESTIONS} current={question} onPick={setQuestion} />
        </Field>
        <More>
          <Field label="Steps" hint={maxSteps === 1 ? '1: no room for a tool, so it answers from memory.' : 'The most times the LLM may be asked. On the last one it gets no tools: it must answer with what it has.'}>
            <Range label="" value={maxSteps} min={1} max={10} onChange={setMaxSteps} />
          </Field>
          {info && <Told system={info.webSystem} tools={info.webTools} />}
        </More>
      </div>
      <div style={{ padding: '16px 20px 24px', maxWidth: 900 }}>
        {a.run.start || a.busy ? <Timeline run={a.run} busy={a.busy} /> : <TryThis steps={[
          <>Press <b>Ask</b>. The answer changes over time, so the LLM can’t know it from memory.</>,
          <>Watch each step: what the LLM <b>asks for</b>, and what your code brings back.</>,
          <>In <b>More settings</b>, set Steps to 1 and ask again: no tools, so it guesses.</>,
        ]} />}
      </div>
    </div>
  );
}

const RAG_QUESTIONS: [string, string][] = [
  ['Sam’s question', 'Who on my team is off next week? Does it clash with the release?'],
  ['Who owns 4.2', 'Who owns release 4.2, and are they around that week?'],
  ['When is 4.2', 'When does release 4.2 go live?'],
  ['Not in the files', 'What will the weather be on release day?'],
];

/** Index and Reset for a chapter's own copy of the files, and how many chunks it holds. */
export function Files({ chapter, chunks, onChange }: { chapter: number; chunks: number | null | undefined; onChange: () => void }) {
  const [busy, setBusy] = useState('');
  async function manage(what: 'index' | 'reset') {
    setBusy(what === 'index' ? 'Indexing… (files already embedded in chapter 5 are reused)' : 'Resetting…');
    const res = await fetch(`/api/ch${chapter}/${what}`, { method: 'POST', body: '{}' });
    setBusy(res.ok ? '' : (await res.json()).error);
    onChange();
  }
  return (
    <div className="pg5-row">
      {busy ? <span className="muted pg5-row">{/…$/.test(busy) && <LoaderCircle className="spin" size={14} />}{busy}</span>
        : <span className="muted">{chunks ? `${chunks} chunks, in Postgres (schema ch0${chapter})` : 'Not indexed yet.'}</span>}
      <button className={`btn ${chunks ? 'ghost' : 'default'} xs`} onClick={() => manage('index')} disabled={!!busy}>{chunks ? 'Index again' : 'Index the files'}</button>
      {!!chunks && <button className="btn ghost xs" onClick={() => manage('reset')} disabled={!!busy}>Reset</button>}
    </div>
  );
}

/** The person logged in, in plain words: name, team, and what their keys open. */
export const whoHint = (p: { name: string; team: string; keys: string[] } | undefined) => !p ? '' :
  `${p.name}, ${p.team}. ${p.keys.includes('role:manager') || p.keys.includes('role:hr') ? 'Can open PeopleHub’s leave list.' : 'Can’t open the leave list: it is for managers and HR.'}`;

export function AgenticPlayground() {
  const { info, load } = useInfo6();
  const a = useAgent();
  const [who, setWho] = useState('sam');
  const [mode, setMode] = useState<'agent' | 'one'>('agent');
  const [question, setQuestion] = useState(RAG_QUESTIONS[0]![1]);
  const [maxSteps, setMaxSteps] = useState(6);
  const [page, setPage] = useState<number | null>(null);
  const ask = (q = question) => { setPage(null); a.go('/api/ch6/rag', { question: q, as: who, mode, maxSteps }); };
  const me = info?.people.find(p => p.id === who);
  // Every page the run brought back, by number: for the answer's [n] links.
  const all = new Map<number, Page>();
  for (const c of [...a.run.code, ...a.run.turns.flatMap(t => t.calls)]) if (Array.isArray(c.show) && c.tool === 'search_files') for (const p of c.show as Page[]) all.set(p.n, p);
  const open = page ? all.get(page) : null;
  const ran = !!(a.run.start || a.busy);
  return (
    <div className="pg5">
      <div className="pg5-top">
        <Intro title="SimAI v4 · the agent picks its own searches">Same files and logins as before. Now the LLM decides what to search for, and how many times.</Intro>
        {info && !info.chunks && <Field label="Files"><Files chapter={6} chunks={info.chunks} onChange={load} /></Field>}
        <Field label="Who asks" hint={whoHint(me)}>
          <Seg value={who} onChange={setWho} options={(info?.people ?? []).map(p => [p.id, `${p.name.split(' ')[0]} · ${p.team}`] as [string, string])} />
        </Field>
        <Field label="How SimAI works" hint={mode === 'one' ? 'The code searches once, with the whole question, then the LLM answers.' : 'The LLM writes its own searches, one after another, until it has enough.'}>
          <Seg value={mode} onChange={setMode} options={[['one', 'One search (v3)'], ['agent', 'Agent picks its searches (v4)']]} />
        </Field>
        <Field label="Question" hint={`Today, in the story, is ${info?.today ?? '…'}.`}>
          <form className="pg5-row" onSubmit={e => { e.preventDefault(); ask(); }}>
            <input className="input" value={question} onChange={e => setQuestion(e.target.value)} style={{ flex: 1 }} />
            {a.busy ? <button className="btn outline sm" type="button" onClick={a.stop}><Square />Stop</button> : <button className="btn default sm" type="submit" disabled={!info?.chunks}>Ask</button>}
          </form>
          <Tries items={RAG_QUESTIONS} current={question} onPick={setQuestion} disabled={!info?.chunks} />
        </Field>
        <More>
          {mode === 'agent' && <Field label="Steps" hint="The most times the LLM may be asked."><Range label="" value={maxSteps} min={1} max={10} onChange={setMaxSteps} /></Field>}
          {!!info?.chunks && <Field label="Files"><Files chapter={6} chunks={info.chunks} onChange={load} /></Field>}
        </More>
      </div>
      <div className="pg5-panels" style={{ gridTemplateColumns: ran ? 'minmax(0, 1.6fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' }}>
        <div className={ran ? 'pg5-panel' : ''}>
          {ran ? <Timeline run={a.run} busy={a.busy} onPage={setPage} /> : <TryThis steps={[
            <>As <b>Sam</b>, ask Sam’s question with <b>One search (v3)</b>. Count what it misses.</>,
            <>Switch to <b>Agent picks its searches (v4)</b> and ask again. Watch it search once per person.</>,
            <>Log in as <b>Aman</b> and ask once more: the leave list stays closed, whatever the LLM searches for.</>,
          ]} />}
        </div>
        {ran && <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          {question === info?.question && <div className="pg5-panel"><Needed needed={info.needed} run={a.run} /></div>}
          {open && <div className="pg5-panel"><div className="pg5-row"><span className="tok">{open.n}</span><b>{open.title}</b></div><div className="muted" style={{ fontSize: 12 }}>{open.path} › {lastPart(open.heading)}</div><div style={{ whiteSpace: 'pre-wrap', fontSize: 12.5 }}>{open.content}</div></div>}
          {!open && all.size > 0 && <div className="muted" style={{ fontSize: 12 }}>Click a page number in the answer to read that page.</div>}
        </div>}
      </div>
    </div>
  );
}
