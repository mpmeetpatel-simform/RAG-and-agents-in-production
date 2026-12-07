// Visuals for ideas the story needs that have no live service behind them: training vs inference (chapter 1),
// the ways to give a model private knowledge (chapter 2) and MMR (chapter 9).
import { useMemo, useState } from 'react';
import { Bar, Figure, Range, Seg } from './kit.tsx';

// ---------- Chapter 1 · Training happens once; inference happens every time you ask ----------
// An illustration, not a real training run: how a model's guess for the next word sharpens with more text read.
const GUESSES = { start: [['Paris', 0.04], ['Lyon', 0.03], ['the', 0.05], ['a', 0.04], ['big', 0.03]], end: [['Paris', 0.71], ['the', 0.06], ['located', 0.04], ['a', 0.02], ['Lyon', 0.01]] } as const;
const ACME = [['12 weeks', 0.31], ['16 weeks', 0.22], ['26 weeks', 0.17], ['six months', 0.09], ['20 weeks', 0.05]] as const;

export function Training() {
  const [mode, setMode] = useState<'train' | 'infer'>('train');
  const [passes, setPasses] = useState(0);
  const t = passes / 10;
  const learned = GUESSES.start.map(([w], i) => [w, GUESSES.start[i]![1] * (1 - t) + (GUESSES.end.find(e => e[0] === w)?.[1] ?? 0.01) * t] as const)
    .sort((a, b) => b[1] - a[1]);
  return (
    <Figure
      controls={<>
        <Seg value={mode} onChange={setMode} options={[['train', 'Training: once, months'], ['infer', 'Inference: every question, seconds']]} />
        {mode === 'train' && <Range label="Text read" value={passes} min={0} max={10} onChange={setPasses} show={v => `${v * 1.5} trillion tokens`} />}
      </>}
      caption={mode === 'train'
        ? <>Training: the model reads a huge pile of mostly public text and, billions of times, nudges its <b>weights</b> (numbers inside it) so the real next word gets a higher score. Slide <b>Text read</b> and watch “Paris” win. It takes months and millions in computing, and then the weights are <b>frozen</b>.</>
        : <>Inference: the frozen model reads your prompt and picks the next token, again and again. Nothing you type changes its weights. It never read Acme's policy, so it can only guess what <b>sounds</b> likely, and it sounds just as sure. The true answer, 20 weeks, is near the bottom.</>}>
      <div className="grid2">
        <div className="card">
          <h6>{mode === 'train' ? 'Text it learns from' : 'Your prompt'}</h6>
          {mode === 'train'
            ? <div className="muted" style={{ fontSize: 12, display: 'grid', gap: 4 }}>
                <span>…the capital of France is Paris, a city of…</span><span>…flights from Paris to…</span><span>…Paris, the capital of France…</span>
                <span style={{ opacity: 0.6 }}>Wikipedia, books, code, forums… up to a cutoff date. Not Acme's files.</span>
              </div>
            : <div className="doc">At Acme, the primary caregiver gets this many weeks of parental leave:</div>}
        </div>
        <div className="card">
          <h6>{mode === 'train' ? '“The capital of France is ___”' : 'Its guesses for the next words'}</h6>
          <div style={{ display: 'grid', gap: 5 }}>
            {(mode === 'train' ? learned : ACME).map(([w, p]) => (
              <div key={w} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 44px', gap: 8, alignItems: 'center', fontSize: 12 }}>
                <span className="mono">{w}</span><Bar value={p / 0.75} /><span className="mono muted">{(p * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Figure>
  );
}

// ---------- Chapter 2 · Four ways to give a model knowledge it doesn't have ----------
type Need = 'facts' | 'fresh' | 'sources' | 'perms' | 'big' | 'cheap';
const NEEDS: [Need, string, string][] = [['facts', 'Knows Acme\'s facts', 'Facts'], ['fresh', 'Same-day updates', 'Updates'], ['sources', 'Shows where it says so', 'Sources'], ['perms', 'Respects who may see what', 'Permissions'], ['big', 'Works with 2,000+ files', '2,000+ files'], ['cheap', 'Cheap per question', 'Cost']];
const OPTIONS: { name: string; how: string; verdict: Record<Need, [boolean, string]> }[] = [
  { name: 'Ask as is', how: 'Just send the question.', verdict: {
    facts: [false, 'Never read them: guesses.'], fresh: [false, 'Frozen at its cutoff.'], sources: [false, 'Nothing to point at.'], perms: [true, 'Knows nothing, so leaks nothing.'], big: [false, 'Files aren\'t used at all.'], cheap: [true, 'Only the question.'] } },
  { name: 'Fine-tune', how: 'Train the model more, on Acme\'s files.', verdict: {
    facts: [false, 'Learns the style; facts stick poorly and get mixed up.'], fresh: [false, 'Retrain for every policy change.'], sources: [false, 'Facts are blurred into weights.'], perms: [false, 'Everyone gets one model that read everything.'], big: [true, 'Training can read many files.'], cheap: [true, 'Cheap to ask, costly to train.'] } },
  { name: 'Paste everything', how: 'Put all files in every prompt.', verdict: {
    facts: [true, 'They\'re right there.'], fresh: [true, 'Paste the new file.'], sources: [true, 'It can quote them.'], perms: [false, 'Unless you filter, everyone\'s prompt holds everything.'], big: [false, '205,749 tokens with the archive: over most windows.'], cheap: [false, 'Every question reads every token.'] } },
  { name: 'Look it up', how: 'Find the right pages, paste only those.', verdict: {
    facts: [true, 'From the pages it was given.'], fresh: [true, 'Re-index the changed file.'], sources: [true, 'Numbered sources, [n] citations.'], perms: [true, 'Search filters by who asks.'], big: [true, 'Search scales with an index.'], cheap: [true, '~1,500 tokens a question.'] } },
];

export function Options() {
  const [need, setNeed] = useState<Need>('facts');
  const [pick, setPick] = useState<number | null>(null);
  const passes = (o: (typeof OPTIONS)[number]) => NEEDS.filter(([n]) => o.verdict[n][0]).length;
  return (
    <Figure
      controls={<Seg value={need} onChange={v => { setNeed(v); setPick(null); }} options={NEEDS.map(([n, , short]) => [n, short])} />}
      caption={<>Acme needs all six. Pick a need to see who passes. Only one option passes everything.</>}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr className="muted" style={{ fontSize: 11.5 }}><td>Option</td><td>{NEEDS.find(n => n[0] === need)![1]}</td><td style={{ textAlign: 'right' }}>All six</td></tr></thead>
        <tbody>{OPTIONS.map((o, i) => {
          const [ok, why] = o.verdict[need];
          return (
            <tr key={o.name} className={pick === i ? 'row-on' : ''} onClick={() => setPick(pick === i ? null : i)} style={{ cursor: 'pointer' }}>
              <td><b>{o.name}</b><div className="muted" style={{ fontSize: 11.5 }}>{o.how}</div></td>
              <td><span className={ok ? 'ok' : 'muted'}>{ok ? '✓' : '✗'}</span> {why}</td>
              <td className="mono" style={{ textAlign: 'right' }}>{passes(o)}/6</td>
            </tr>
          );
        })}</tbody>
      </table>
      {pick !== null && <div className="card rise" style={{ marginTop: 10, fontSize: 12.5, display: 'grid', gap: 3 }}>
        {NEEDS.map(([n, l]) => { const [ok, why] = OPTIONS[pick]!.verdict[n]; return <div key={n}><span className={ok ? 'ok' : 'muted'}>{ok ? '✓' : '✗'}</span> <b>{l}:</b> {why}</div>; })}
      </div>}
    </Figure>
  );
}

// ---------- Chapter 9 · MMR: relevant, and different from what's already picked ----------
function seeded(n: number) { let s = n; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const Q: [number, number] = [120, 130];
const DOTS = (() => {
  const r = seeded(5), out: { p: [number, number]; label: string }[] = [];
  for (let i = 0; i < 6; i++) out.push({ p: [205 + r() * 22, 112 + r() * 22], label: 'team page: “weekly meeting is…”' }); // near-copies, very relevant
  const others = ['all-hands schedule', 'meeting rooms', 'onboarding: first week', 'calendar etiquette', 'remote meetings', 'holiday calendar', 'canteen hours', 'parking rules'];
  others.forEach((label, i) => { const a = (i / others.length) * Math.PI * 2; const d = 95 + r() * 150; out.push({ p: [Q[0] + Math.cos(a) * d * 1.6, Q[1] + Math.sin(a) * d * 0.55], label }); });
  return out;
})();
const near = (a: [number, number], b: [number, number]) => 1 / (1 + Math.hypot(a[0] - b[0], a[1] - b[1]) / 60); // 0–1, like a similarity

export function Mmr() {
  const [lambda, setLambda] = useState(1);
  const picked = useMemo(() => {
    const out: number[] = [], left = DOTS.map((_, i) => i);
    while (out.length < 5) {
      let best = 0, bestScore = -Infinity;
      left.forEach((i, k) => {
        const rel = near(DOTS[i]!.p, Q), dup = out.length ? Math.max(...out.map(j => near(DOTS[i]!.p, DOTS[j]!.p))) : 0;
        const s = lambda * rel - (1 - lambda) * dup;
        if (s > bestScore) { bestScore = s; best = k; }
      });
      out.push(left.splice(best, 1)[0]!);
    }
    return out;
  }, [lambda]);
  const rel = picked.reduce((s, i) => s + near(DOTS[i]!.p, Q), 0) / 5;
  const copies = picked.filter(i => i < 6).length;
  return (
    <Figure
      controls={<Range label="λ (1 = relevance only)" value={lambda} min={0} max={1} step={0.05} onChange={setLambda} show={v => v.toFixed(2)} />}
      caption={<>“When are team meetings?” At <b>λ = 1</b> the top 5 are all copies. Lower it, and copies are pushed out. Now: <b>{copies}</b> of 5 are copies. Too low, and parking gets in.</>}>
      <svg viewBox="0 0 600 260">
        {DOTS.map((d, i) => {
          const on = picked.includes(i);
          return <g key={i}>
            <circle cx={d.p[0]} cy={d.p[1]} r={on ? 6 : 4} fill={on ? 'var(--foreground)' : 'var(--border-strong)'} />
            {on && <text x={d.p[0] + 9} y={d.p[1] + (i < 6 ? (i - 2.5) * 11 : 4)} fontSize={10} fill="var(--muted-foreground)">{picked.indexOf(i) + 1}. {d.label}</text>}
          </g>;
        })}
        <circle cx={Q[0]} cy={Q[1]} r={7} fill="var(--background)" stroke="var(--foreground)" strokeWidth={2.5} />
      </svg>
    </Figure>
  );
}
