// Playground, chapter 7: Subagents. SimAI v4 (one agent) or v5 (a main agent that hands each part to a helper),
// over Postgres schema ch07, as the person logged in. The timeline is chapter 6's; each helper's own run folds open under its call.
// The lesson's visuals (viz/subagents.tsx) use the same pieces.
import { Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { allCalls, Files, Needed, Rich, Timeline, useAgent, whoHint, type Page, type Run } from './pg6.tsx';
import { Field, Intro, More, Range, Seg, Tries, TryThis } from './viz/kit.tsx';

export type Info7 = {
  people: { id: string; name: string; team: string; keys: string[] }[]; chunks: number | null; today: string; question: string;
  needed: { label: string }[]; off: { department: string; people: string[] }[]; mainRules: string; helperRules: string;
};
export const useInfo7 = () => {
  const [info, setInfo] = useState<Info7 | null>(null);
  const load = () => fetch('/api/ch7').then(r => r.json()).then(setInfo, () => {});
  useEffect(() => { load(); }, []);
  return { info, load };
};

/** What a run cost, counted from what it did: every time an LLM was asked, the main agent's and each helper's. */
export function cost(run: Run) {
  const runs = (r: Run): Run[] => [r, ...r.turns.flatMap(t => t.calls).flatMap(c => (c.sub ? runs(c.sub) : []))];
  const turns = runs(run).flatMap(r => r.turns).filter(t => t.tokens);
  return {
    calls: turns.length,
    tokens: turns.reduce((s, t) => s + t.tokens![0] + t.tokens![1], 0),
    mainRead: run.turns.filter(t => t.tokens).at(-1)?.tokens![0] ?? 0,
    helpers: allCalls(run).filter(c => c.tool === 'ask_helper').length,
  };
}

/** Of the people who are off, the ones the answer names (by first name). */
export const namedIn = (text: string, off: Info7['off']) => off.flatMap(d => d.people).filter(n => text.includes(n.split(' ')[0]!));

/** The four measures, as a small table: what each one is, and the number. */
export function Measures({ run, info }: { run: Run; info: Info7 }) {
  const c = cost(run), all = info.off.flatMap(d => d.people).length;
  const rows: [string, string, string][] = [
    ['People named', run.done ? `${namedIn(run.done.text, info.off).length} of ${all}` : '…', 'who is off, in the answer'],
    ['LLM calls', String(c.calls), c.helpers ? `main agent and ${c.helpers} helpers` : 'one agent'],
    ['Tokens', c.tokens.toLocaleString('en'), 'read and written, in all'],
    ['Main agent read', c.mainRead.toLocaleString('en'), 'tokens, to write the answer'],
    ['Seconds', run.done ? (run.done.ms / 1000).toFixed(0) : '…', 'start to answer'],
  ];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'auto auto 1fr', gap: '3px 10px', fontSize: 12.5, alignItems: 'baseline' }}>
      {rows.map(([k, v, what]) => [<span key={k} className="muted">{k}</span>, <b key={`${k}v`} className="mono">{v}</b>, <span key={`${k}w`} className="muted" style={{ fontSize: 11.5 }}>{what}</span>])}
    </div>
  );
}

const QUESTIONS: [string, string][] = [
  ['Arjun’s question', 'Who is off next week? Go through every department: its head and its leads.'],
  ['HR or IT', 'Is anyone in HR or IT off next week? Their head or one of their leads.'],
  ['Sam’s question', 'Who on Sam Okafor’s team is off next week? Does it clash with release 4.2?'],
  ['When is 4.2', 'When does release 4.2 go live?'],
];

export function TeamPlayground() {
  const { info, load } = useInfo7();
  const a = useAgent();
  const [who, setWho] = useState('arjun');
  const [mode, setMode] = useState<'v4' | 'v5'>('v5');
  const [question, setQuestion] = useState(QUESTIONS[0]![1]);
  const [maxSteps, setMaxSteps] = useState(6);
  const [page, setPage] = useState<number | null>(null);
  const ask = (q = question) => { setPage(null); a.go('/api/ch7/run', { question: q, as: who, mode, maxSteps }); };
  const me = info?.people.find(p => p.id === who);
  // Every page any search brought back, helpers' included, by number: for the answer's [n] links.
  const all = new Map<number, Page>();
  for (const c of allCalls(a.run)) if (Array.isArray(c.show) && c.tool === 'search_files') for (const p of c.show as Page[]) all.set(p.n, p);
  const open = page ? all.get(page) : null;
  const ran = !!(a.run.start || a.busy);
  return (
    <div className="pg5">
      <div className="pg5-top">
        <Intro title="SimAI v5 · a main agent and helpers">A big question is split up. Each helper does its own searches and sends back only a short report.</Intro>
        {info && !info.chunks && <Field label="Files"><Files chapter={7} chunks={info.chunks} onChange={load} /></Field>}
        <Field label="Who asks" hint={me ? `${whoHint(me)} Every helper searches with the same login.` : ''}>
          <Seg value={who} onChange={setWho} options={(info?.people ?? []).map(p => [p.id, `${p.name.split(' ')[0]} · ${p.team}`] as [string, string])} />
        </Field>
        <Field label="How SimAI works" hint={mode === 'v4' ? 'One agent does every search itself, and reads every result.' : 'The main agent hands each department to a helper, and reads only the helpers’ reports.'}>
          <Seg value={mode} onChange={setMode} options={[['v4', 'One agent (v4)'], ['v5', 'Main agent + helpers (v5)']]} />
        </Field>
        <Field label="Question" hint={`Today, in the story, is ${info?.today ?? '…'}.`}>
          <form className="pg5-row" onSubmit={e => { e.preventDefault(); ask(); }}>
            <input className="input" value={question} onChange={e => setQuestion(e.target.value)} style={{ flex: 1 }} />
            {a.busy ? <button className="btn outline sm" type="button" onClick={a.stop}><Square />Stop</button> : <button className="btn default sm" type="submit" disabled={!info?.chunks}>Ask</button>}
          </form>
          <Tries items={QUESTIONS} current={question} onPick={setQuestion} disabled={!info?.chunks} />
        </Field>
        <More>
          <Field label="Steps" hint="The most times the main agent may be asked."><Range label="" value={maxSteps} min={1} max={10} onChange={setMaxSteps} /></Field>
          {!!info?.chunks && <Field label="Files"><Files chapter={7} chunks={info.chunks} onChange={load} /></Field>}
        </More>
      </div>
      <div className="pg5-panels" style={{ gridTemplateColumns: ran ? 'minmax(0, 1.6fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' }}>
        <div className={ran ? 'pg5-panel' : ''}>
          {ran ? <Timeline run={a.run} busy={a.busy} onPage={setPage} /> : <TryThis steps={[
            <>As <b>Arjun</b>, ask Arjun’s question with <b>One agent (v4)</b>. Note who it names, and how many tokens it reads.</>,
            <>Switch to <b>Main agent + helpers (v5)</b> and ask again. Open a helper to see its own searches.</>,
            <>Ask <b>When is 4.2</b> both ways: for one lookup, helpers only add cost.</>,
          ]} />}
        </div>
        {ran && <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          {info && a.run.start && <div className="pg5-panel"><Measures run={a.run} info={info} /></div>}
          {info && question === info.question && <div className="pg5-panel"><Needed needed={info.needed} run={a.run} /></div>}
          {open && <div className="pg5-panel"><div className="pg5-row"><span className="tok">{open.n}</span><b>{open.title}</b></div><div className="muted" style={{ fontSize: 12 }}>{open.path} › {open.heading.split(' › ').at(-1)}</div><div style={{ whiteSpace: 'pre-wrap', fontSize: 12.5 }}><Rich text={open.content} /></div></div>}
          {!open && all.size > 0 && <div className="muted" style={{ fontSize: 12 }}>Click a page number in the answer to read that page.</div>}
        </div>}
      </div>
    </div>
  );
}
