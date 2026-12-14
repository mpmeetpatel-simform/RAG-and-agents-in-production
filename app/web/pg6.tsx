// Playground, chapter 6: two tabs.
//   Web agent       the smallest agent: an LLM, two tools (search the web with TinyFish, read a page), a loop
//   Agentic RAG     SimAI v4: the same loop with one tool, search_files, run as the person logged in (Postgres schema ch06)
// Both draw the run as it happens (the timeline): each time the LLM is asked, what it asked for, what came back, the answer.
// The lesson's visuals (viz/agents.tsx) use the same pieces.
import { ChevronDown, ChevronRight, LoaderCircle, Square } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Range, Seg } from './viz/kit.tsx';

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
  | { type: 'check'; problems: string[]; sent: string } // chapter 7: the code's check, and what it sent
  | { type: 'done'; text: string; steps: number; calls: number; ms: number; stopped: boolean }
  | { type: 'pages'; pages: Page[] }
  | { type: 'error'; error: string };

export type Call = { id: string; tool: string; input: Record<string, string>; by?: 'code'; show?: unknown; error?: string; ms?: number };
export type Turn = { step: number; messages: number; think: string[]; calls: Call[]; text: string; ms?: number; tokens?: [number, number, number] };
export type Run = { start?: Extract<Ev, { type: 'start' }>; code: Call[]; turns: Turn[]; done?: Extract<Ev, { type: 'done' }>; check?: Extract<Ev, { type: 'check' }>; error?: string };

/** Fold the events into what the timeline draws: the code's own calls (SimAI v3), then one turn per time the LLM was asked. */
function fold(events: Ev[]): Run {
  const run: Run = { code: [], turns: [] };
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
    else if (e.type === 'check') run.check = e;
    else if (e.type === 'done') run.done = e;
    else if (e.type === 'error') run.error = e.error;
  }
  return run;
}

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
      const res = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: ctl.signal });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (rest + value).split('\n');
        rest = lines.pop()!;
        const got = lines.filter(Boolean).map(l => JSON.parse(l) as Ev);
        if (got.length) setEvents(prev => [...prev, ...got]);
      }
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
      {run.check && <div className="pg5-step rise"><span className="n">{run.check.problems.length ? '✗' : '✓'}</span><div style={{ display: 'grid', gap: 4 }}>
        <b>The code checks the answer</b>
        {run.check.problems.length ? run.check.problems.map(p => <span key={p} style={{ fontSize: 12.5 }}>✗ {p}</span>) : <span style={{ fontSize: 12.5 }}>✓ every [n] and link is one a tool returned</span>}
        <div style={{ fontSize: 13.5 }}><span className="muted">{run.check.problems.length ? 'Sent instead, written by the code: ' : 'Sent as written.'}</span>{run.check.problems.length ? <b>{run.check.sent}</b> : null}</div>
      </div></div>}
      {run.done && <div className="pg5-step"><span className="n">=</span><div>
        <b>{run.done.stopped ? 'Stopped: out of steps.' : run.code.length ? '1 search, then the answer.' : `${run.done.calls} tool call${run.done.calls === 1 ? '' : 's'}, ${run.done.steps} times asked, ${secs(run.done.ms)}.`}</b>
      </div></div>}
      {busy && !run.turns.length && !run.code.length && !run.error && <span className="muted pg5-row"><LoaderCircle className="spin" size={14} />Starting…</span>}
    </div>
  );
}

/** The 7 pages Sam's question needs, ticked off as the run's searches bring them back. */
export function Needed({ needed, run }: { needed: { label: string }[]; run: Run }) {
  const got = new Set([...run.code, ...run.turns.flatMap(t => t.calls)].flatMap(c => (c.tool === 'search_files' && Array.isArray(c.show) ? (c.show as Page[]).flatMap(p => p.covers ?? []) : [])));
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

const WEB_QUESTIONS = [
  'What is the newest Node.js LTS version, and until when is it supported?',
  'What changed in the latest PostgreSQL release?',
  'What is the latest major version of the Vercel AI SDK, and what is new in it?',
];

export function WebAgentPlayground() {
  const { info } = useInfo6();
  const a = useAgent();
  const [question, setQuestion] = useState(WEB_QUESTIONS[0]!);
  const [maxSteps, setMaxSteps] = useState(6);
  const ask = (q = question) => a.go('/api/ch6/web', { question: q, maxSteps });
  return (
    <div className="pg5">
      <div className="pg5-top">
        <div><b>The smallest agent</b> <span className="muted">· an LLM, two tools (search the web with TinyFish, read a page), and a loop. Not SimAI: it answers from the open web.</span></div>
        {info && !info.searchKey && <div className="note" style={{ margin: 0 }}>The web search needs a TinyFish key. Open <b>Setup → Web search → TinyFish</b> and paste one (free).</div>}
        <form className="pg5-row" onSubmit={e => { e.preventDefault(); ask(); }}>
          <input className="input" value={question} onChange={e => setQuestion(e.target.value)} style={{ flex: 1 }} />
          {a.busy ? <button className="btn outline sm" type="button" onClick={a.stop}><Square />Stop</button> : <button className="btn default sm" type="submit">Ask</button>}
        </form>
        <div className="pg5-row">
          <span className="muted">Try</span>
          {WEB_QUESTIONS.map(q => <button key={q} type="button" className="btn outline xs" onClick={() => { setQuestion(q); ask(q); }}>{q}</button>)}
        </div>
        <div className="pg5-row">
          <Range label="Most times the LLM may be asked" value={maxSteps} min={1} max={10} onChange={setMaxSteps} />
          <span className="muted" style={{ fontSize: 12 }}>{maxSteps === 1 ? '1: no room for a tool, so it answers from memory.' : 'On the last one it gets no tools: it must answer with what it has.'}</span>
        </div>
        {info && <Told system={info.webSystem} tools={info.webTools} />}
      </div>
      <div style={{ padding: '8px 20px 24px', maxWidth: 900 }}>
        {a.run.start || a.busy ? <Timeline run={a.run} busy={a.busy} /> : <p className="muted">Ask a question whose answer changes over time. Watch what the LLM asks for, and what comes back.</p>}
      </div>
    </div>
  );
}

const RAG_QUESTIONS: [string, string][] = [
  ['Sam’s question', 'Who on my team is off next week? Does it clash with the release?'],
  ['Two lookups', 'Who owns release 4.2, and are they around that week?'],
  ['One lookup', 'When does release 4.2 go live?'],
  ['Not in the files', 'What will the weather be on release day?'],
];

export function AgenticPlayground() {
  const { info, load } = useInfo6();
  const a = useAgent();
  const [who, setWho] = useState('sam');
  const [mode, setMode] = useState<'agent' | 'one'>('agent');
  const [question, setQuestion] = useState(RAG_QUESTIONS[0]![1]);
  const [maxSteps, setMaxSteps] = useState(6);
  const [busy, setBusy] = useState('');
  const [page, setPage] = useState<number | null>(null);
  const ask = (q = question) => { setPage(null); a.go('/api/ch6/rag', { question: q, as: who, mode, maxSteps }); };
  async function manage(what: 'index' | 'reset') {
    setBusy(what === 'index' ? 'Indexing… (files already embedded in chapter 5 are reused)' : 'Resetting…');
    const res = await fetch(`/api/ch6/${what}`, { method: 'POST', body: '{}' });
    setBusy(res.ok ? '' : (await res.json()).error);
    load();
  }
  const me = info?.people.find(p => p.id === who);
  // Every page the run brought back, by number: for the answer's [n] links.
  const all = new Map<number, Page>();
  for (const c of [...a.run.code, ...a.run.turns.flatMap(t => t.calls)]) if (Array.isArray(c.show) && c.tool === 'search_files') for (const p of c.show as Page[]) all.set(p.n, p);
  const open = page ? all.get(page) : null;
  const isSams = question === info?.question;
  return (
    <div className="pg5">
      <div className="pg5-top">
        <div className="pg5-row">
          <b>SimAI v4</b><span className="muted">· chapter 6's files, in Postgres (schema ch06) · {info?.chunks === null ? 'not indexed' : `${info?.chunks ?? '…'} chunks`}</span>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
            <button className="btn outline xs" onClick={() => manage('index')} disabled={!!busy}>Index</button>
            <button className="btn ghost xs" onClick={() => manage('reset')} disabled={!!busy}>Reset</button>
          </span>
        </div>
        {busy && <div className="muted pg5-row">{/…$/.test(busy) && <LoaderCircle className="spin" size={14} />}{busy}</div>}
        <div className="pg5-row">
          <span className="muted">Log in as</span>
          <Seg value={who} onChange={setWho} options={(info?.people ?? []).map(p => [p.id, `${p.name.split(' ')[0]} · ${p.team}`] as [string, string])} />
        </div>
        {me && <div className="pg5-row" style={{ fontSize: 12 }}><span className="muted">Keys</span>{me.keys.map(k => <span key={k} className="tok">{k}</span>)}
          <span className="muted">{me.keys.includes('role:manager') || me.keys.includes('role:hr') ? 'Opens PeopleHub’s leave list.' : 'The leave list is for managers and HR: not for this login.'}</span></div>}
        <div className="pg5-row">
          <span className="muted">SimAI</span>
          <Seg value={mode} onChange={setMode} options={[['one', 'v3 · one search'], ['agent', 'v4 · the agent picks its searches']]} />
          {mode === 'agent' && <Range label="Most times asked" value={maxSteps} min={1} max={10} onChange={setMaxSteps} />}
        </div>
        <form className="pg5-row" onSubmit={e => { e.preventDefault(); ask(); }}>
          <input className="input" value={question} onChange={e => setQuestion(e.target.value)} style={{ flex: 1 }} />
          {a.busy ? <button className="btn outline sm" type="button" onClick={a.stop}><Square />Stop</button> : <button className="btn default sm" type="submit" disabled={!info?.chunks}>Ask</button>}
        </form>
        <div className="pg5-row">
          <span className="muted">Try</span>
          {RAG_QUESTIONS.map(([kind, q]) => <button key={q} type="button" className="btn outline xs" onClick={() => { setQuestion(q); ask(q); }} disabled={!info?.chunks}><span className="muted">{kind}:</span> {q}</button>)}
        </div>
        <div className="muted" style={{ fontSize: 12 }}>Today, in the story, is {info?.today ?? '…'}. {info?.chunks ? 'The keys come from who is logged in, inside the tool: the LLM only writes the query.' : 'Press Index first.'}</div>
      </div>
      <div className="pg5-panels" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)' }}>
        <div className="pg5-panel">
          {a.run.start || a.busy ? <Timeline run={a.run} busy={a.busy} onPage={setPage} /> : <span className="muted">Ask Sam's question both ways, and as Sam and as Aman.</span>}
        </div>
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          {isSams && info && <div className="pg5-panel"><Needed needed={info.needed} run={a.run} /></div>}
          {open && <div className="pg5-panel"><div className="pg5-row"><span className="tok">{open.n}</span><b>{open.title}</b></div><div className="muted" style={{ fontSize: 12 }}>{open.path} › {lastPart(open.heading)}</div><div style={{ whiteSpace: 'pre-wrap', fontSize: 12.5 }}>{open.content}</div></div>}
          {!open && all.size > 0 && <div className="muted" style={{ fontSize: 12 }}>Click a page number in the answer to read that page.</div>}
        </div>
      </div>
    </div>
  );
}
