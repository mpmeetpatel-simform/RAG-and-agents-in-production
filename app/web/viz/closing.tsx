// The course's last slide: what comes after a working SimAI. No code: where each idea sits on SimAI's path,
// and one small picture of what it does. All numbers are illustrations.
//   closing   Is it good? (evals, benchmarks) · Is it cheap? (semantic cache, prompt cache, model routing)
import { useState, type ReactNode } from 'react';
import { Kind, Label, Range, Seg } from './kit.tsx';

type Term = 'evals' | 'bench' | 'semantic' | 'prompt' | 'route';
const NODES = ['Question', 'Cache', 'Search files', 'LLM', 'Answer'] as const;
const TERMS: { id: Term; name: string; group: 'good' | 'cheap'; at: (typeof NODES)[number][]; line: string }[] = [
  { id: 'evals', name: 'Evals', group: 'good', at: ['Answer'], line: 'A test sheet for SimAI: questions with known answers. Change anything, run it again, compare scores.' },
  { id: 'bench', name: 'Benchmarks', group: 'good', at: ['Search files', 'LLM'], line: 'Public test sheets that rank models. A good start for choosing, but your own evals decide.' },
  { id: 'semantic', name: 'Semantic caching', group: 'cheap', at: ['Cache'], line: 'Seen a question that means the same? Send back that answer: no search, no LLM.' },
  { id: 'prompt', name: 'Prompt caching', group: 'cheap', at: ['LLM'], line: 'The provider keeps the start of a prompt it has read before. The same start again costs a fraction.' },
  { id: 'route', name: 'Model routing', group: 'cheap', at: ['LLM'], line: 'Easy questions go to a small, cheap model; only hard ones to the big one.' },
];

export function Closing() {
  const [term, setTerm] = useState<Term>('evals');
  const t = TERMS.find(x => x.id === term)!;
  const pick = (g: 'good' | 'cheap', title: string) => (
    <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
      <Label>{title}</Label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {TERMS.filter(x => x.group === g).map(x =>
          <button key={x.id} className={`btn ${x.id === term ? 'default' : 'outline'} sm`} onClick={() => setTerm(x.id)}>{x.name}</button>)}
      </div>
    </div>
  );
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>{pick('good', 'Is it good?')}{pick('cheap', 'Is it cheap?')}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {NODES.map((n, i) => <span key={n} style={{ display: 'contents' }}>
            {i > 0 && <span className="muted">→</span>}
            <span className="node" style={{ transition: 'all .2s', ...(t.at.includes(n) ? { borderColor: 'var(--foreground)', fontWeight: 600 } : { opacity: n === 'Cache' && term !== 'semantic' ? 0.4 : 1 }),
              ...(n === 'Cache' ? { borderStyle: 'dashed' } : {}) }}>{n}</span>
          </span>)}
        </div>
        <div key={term} className="rise" style={{ display: 'grid', gap: 12 }}>
          <span style={{ fontSize: 14 }}>{t.line}</span>
          {term === 'evals' ? <Evals /> : term === 'bench' ? <Bench /> : term === 'semantic' ? <Semantic /> : term === 'prompt' ? <PromptCache /> : <Route />}
        </div>
      </div>
      <div className="cap"><Kind k="illustration" />toy numbers that show the idea, not measured runs.</div>
    </div>
  );
}

const Card = ({ children, dim, strong }: { children: ReactNode; dim?: boolean; strong?: boolean }) =>
  <div className="card" style={{ padding: '5px 10px', fontSize: 12.5, opacity: dim ? 0.5 : 1, ...(strong ? { borderColor: 'var(--foreground)' } : {}) }}>{children}</div>;
const Mark = ({ ok }: { ok: boolean }) => <b className={ok ? 'ok' : ''} style={{ width: 14, display: 'inline-block' }}>{ok ? '✓' : '✗'}</b>;
const Meter = ({ value, max, label }: { value: number; max: number; label: string }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 90px', gap: 10, alignItems: 'center' }}>
    <div style={{ height: 12, borderRadius: 3, background: 'var(--muted)' }}><div style={{ height: '100%', width: `${(value / max) * 100}%`, borderRadius: 3, background: 'var(--foreground)', transition: 'width .5s' }} /></div>
    <b className="mono" style={{ fontSize: 12.5 }}>{label}</b>
  </div>
);

// ---------------------------------------------------------------- evals: one test sheet, two versions of SimAI
const SHEET: [string, string, boolean, boolean][] = [ // question, known answer, right before, right after
  ['How many vacation days do I get?', '25 days', true, true],
  ['Can I carry holiday into next year?', 'Up to 5 days', false, true],
  ['What are the core hours?', '10:00–16:00', true, true],
  ['Who approves my expenses?', 'Your manager', true, false],
  ['What is the taxi limit at night?', '€40', false, true],
  ['Is the office open on Saturday?', 'No', true, true],
];
function Evals() {
  const [v, setV] = useState<'a' | 'b'>('a');
  const right = SHEET.filter(r => (v === 'a' ? r[2] : r[3])).length;
  return <>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 200px', gap: 16 }}>
      <div style={{ display: 'grid', gap: 4 }}>
        {SHEET.map(([q, a, b4, after]) => { const ok = v === 'a' ? b4 : after; return (
          <div key={q} style={{ display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr) 110px', gap: 8, fontSize: 12.5, alignItems: 'center' }}>
            <Mark ok={ok} /><span>{q}</span><span className="mono muted" style={{ fontSize: 11.5 }}>{a}</span>
          </div>); })}
      </div>
      <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
        <Label>Score</Label>
        <b className="mono" style={{ fontSize: 28 }}>{right} / {SHEET.length}</b>
        {v === 'b' && <span className="muted rise" style={{ fontSize: 12 }}>Up overall, but one question broke. Only the sheet shows that.</span>}
      </div>
    </div>
    <div><Seg value={v} onChange={setV} options={[['a', 'SimAI today'], ['b', 'After a change: smaller chunks']]} /></div>
  </>;
}

// ---------------------------------------------------------------- benchmarks: the public ranking vs yours
const MODELS: [string, number, number][] = [['Model A', 71, 58], ['Model B', 66, 74], ['Model C', 62, 69]]; // public score, score on Simform's files
function Bench() {
  const [on, setOn] = useState<'pub' | 'own'>('pub');
  const rows = [...MODELS].sort((a, b) => (on === 'pub' ? b[1] - a[1] : b[2] - a[2]));
  return <>
    <div style={{ display: 'grid', gap: 6 }}>
      {rows.map(([m, p, o], i) =>
        <div key={m} style={{ display: 'grid', gridTemplateColumns: '24px 70px minmax(0, 1fr)', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
          <span className="mono muted">#{i + 1}</span><b>{m}</b><Meter value={on === 'pub' ? p : o} max={100} label={`${on === 'pub' ? p : o} / 100`} />
        </div>)}
    </div>
    <div><Seg value={on} onChange={setOn} options={[['pub', 'Public benchmark'], ['own', 'Your evals, on your files']]} /></div>
  </>;
}

// ---------------------------------------------------------------- semantic caching: how alike is alike enough
const ASKED = 'How many vacation days do I get?';
const LATER: [string, number, boolean][] = [ // later question, how alike (cosine), does the cached answer fit
  ['How many days of holiday do I have?', 0.95, true],
  ['vacation days per year?', 0.91, true],
  ['How many sick days do I get?', 0.86, false],
  ['How many vacation days does a part-timer get?', 0.83, false],
  ['What are the core hours?', 0.32, false],
];
function Semantic() {
  const [th, setTh] = useState(0.9);
  const hits = LATER.filter(l => l[1] >= th), wrong = hits.filter(h => !h[2]).length;
  return <>
    <div style={{ display: 'grid', gap: 8 }}>
      <Card strong>In the cache: “{ASKED}” → <b>25 days</b></Card>
      {LATER.map(([q, s, fits]) => { const hit = s >= th; return (
        <div key={q} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 54px 190px', gap: 10, alignItems: 'center', fontSize: 12.5 }}>
          <span>{q}</span><span className="mono muted">{s.toFixed(2)}</span>
          <span>{hit ? <><b>cache</b> · 0 LLM calls {fits ? <span className="ok">✓</span> : <b>✗ wrong answer</b>}</> : <span className="muted">miss → search + LLM</span>}</span>
        </div>); })}
    </div>
    <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
      <Range label="Alike enough at" value={th} min={0.8} max={0.98} step={0.01} onChange={setTh} show={v => v.toFixed(2)} />
      <span className="mono" style={{ fontSize: 12.5 }}>{hits.length} of {LATER.length} free{wrong ? ` · ${wrong} wrong` : ''}</span>
    </div>
  </>;
}

// ---------------------------------------------------------------- prompt caching: the same start, read once
const BLOCKS: [string, number, boolean][] = [['Instructions', 2, true], ['Tools', 1, true], ['Handbook pages', 5, true], ['Question', 1, false]]; // name, size, same every call
function PromptCache() {
  const [on, setOn] = useState(true);
  const [order, setOrder] = useState<'last' | 'first'>('last');
  const blocks = order === 'last' ? BLOCKS : [BLOCKS[3]!, ...BLOCKS.slice(0, 3)];
  const total = BLOCKS.reduce((n, b) => n + b[1], 0);
  // The cache only covers an unchanged start: everything before the first block that changes.
  const cut = blocks.findIndex(b => !b[2]);
  const cached = on ? blocks.slice(0, cut).reduce((n, b) => n + b[1], 0) : 0;
  const cost = (call: number) => (call === 0 ? total : total - cached + cached * 0.1);
  const calls = [0, 1, 2, 3, 4].map(cost), sum = calls.reduce((a, b) => a + b, 0);
  return <>
    <div style={{ display: 'grid', gap: 8 }}>
      {calls.map((c, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: '50px minmax(0, 1fr) 60px', gap: 10, alignItems: 'center', fontSize: 12 }}>
          <span className="mono muted">call {i + 1}</span>
          <div style={{ display: 'flex', gap: 3 }}>
            {blocks.map(([name, size, same], j) => { const hit = i > 0 && on && j < cut; return (
              <span key={name} title={name} style={{ flex: size, padding: '3px 6px', borderRadius: 4, fontSize: 11, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', transition: 'all .2s',
                border: '1px solid var(--border-strong)', ...(hit ? { borderStyle: 'dashed', color: 'var(--muted-foreground)' } : { background: same ? 'var(--background)' : 'var(--foreground)', color: same ? undefined : 'var(--background)' }) }}>
                {hit ? `${name} · cached` : name}</span>); })}
          </div>
          <b className="mono">{Math.round((c / total) * 100)}%</b>
        </div>))}
    </div>
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <Seg value={on ? 'on' : 'off'} onChange={v => setOn(v === 'on')} options={[['off', 'No cache'], ['on', 'Prompt cache']]} />
      <Seg value={order} onChange={setOrder} options={[['last', 'Question last'], ['first', 'Question first']]} />
      <span className="mono" style={{ fontSize: 12.5 }}>5 calls: {Math.round((sum / (total * 5)) * 100)}% of the full price</span>
    </div>
  </>;
}

// ---------------------------------------------------------------- model routing: small model for easy questions
const QS: [string, boolean][] = [['What are the core hours?', false], ['Is Friday a holiday?', false], ['Who is off next week, in every department?', true], ['What is the taxi limit?', false], ['Compare this year’s leave policy with last year’s', true], ['Where is the expense form?', false]];
const PRICE = { small: 1, big: 10 };
function Route() {
  const [r, setR] = useState<'big' | 'route'>('big');
  const cost = QS.reduce((n, [, hard]) => n + (r === 'big' || hard ? PRICE.big : PRICE.small), 0), max = QS.length * PRICE.big;
  return <>
    <div style={{ display: 'grid', gap: 4 }}>
      {QS.map(([q, hard]) => { const big = r === 'big' || hard; return (
        <div key={q} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 100px', gap: 10, alignItems: 'center', fontSize: 12.5 }}>
          <span>{q}</span>
          <span className="mono" style={{ fontSize: 11.5, padding: '1px 6px', borderRadius: 4, textAlign: 'center', border: '1px solid var(--border-strong)', transition: 'all .2s',
            ...(big ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{big ? 'big model' : 'small model'}</span>
        </div>); })}
    </div>
    <Meter value={cost} max={max} label={`cost ${Math.round((cost / max) * 100)}%`} />
    <div><Seg value={r} onChange={setR} options={[['big', 'Big model for all'], ['route', 'Route by difficulty']]} /></div>
  </>;
}
