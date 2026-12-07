// Chapter 3 (embeddings, similarity, search) and 18 (evaluation).
import { Play, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SENTENCES } from '../../../modules/03-vectors-and-similarity/sentences.ts';
import { Calls, type Call } from '../calls.tsx';
import { Bar, ErrorNote, Figure, Range, RunBar, Seg, useApi, useDrag, useRun } from './kit.tsx';
import real from './real.json';

// ---------- 00 · A map of meaning (live: the real embedding model) ----------
const PHRASES = ['vacation days', 'annual leave', 'time off', 'public holiday', 'sick leave', "doctor's note",
  'parking rules', 'car park', 'electric car charger', 'salary', 'pay day', 'travel expenses'];

export function MeaningMap() {
  const [mine, setMine] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [picked, setPicked] = useState<number | null>(0);
  const texts = [...PHRASES, ...mine];
  const { data, error } = useApi<{ points: [number, number][]; dims: number }>('/api/viz/map', { texts });
  const W = 640, H = 340, pad = 70;
  const pts = useMemo(() => {
    if (!data) return [];
    const xs = data.points.map(p => p[0]), ys = data.points.map(p => p[1]);
    const sx = (v: number) => pad + ((v - Math.min(...xs)) / (Math.max(...xs) - Math.min(...xs) || 1)) * (W - 2 * pad);
    const sy = (v: number) => 30 + ((v - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys) || 1)) * (H - 60);
    return data.points.map(([x, y]) => [sx(x), sy(y)] as [number, number]);
  }, [data]);
  // Labels: try a few spots around each point, keep the first that doesn't overlap one already placed.
  const labels = useMemo(() => {
    const boxes: { x: number; y: number; w: number }[] = [];
    return pts.map(([x, y], i) => {
      const w = (texts[i]!.length + (i >= PHRASES.length ? 7 : 0)) * 6.8;
      const spots = [[9, 4], [9, -10], [9, 18], [-9 - w, 4], [-9 - w, -10], [-9 - w, 18], [9, -24], [9, 32]];
      const fits = ([dx, dy]: number[]) => x + dx! >= 0 && x + dx! + w <= W && !boxes.some(b => x + dx! < b.x + b.w && x + dx! + w > b.x && Math.abs(y + dy! - b.y) < 13);
      const [dx, dy] = spots.find(fits) ?? spots[0]!;
      boxes.push({ x: x + dx!, y: y + dy!, w });
      return [dx!, dy!];
    });
  }, [pts]);
  const near = picked === null || !pts[picked] ? [] : pts.map((p, i) => ({ i, d: Math.hypot(p[0] - pts[picked]![0], p[1] - pts[picked]![1]) }))
    .filter(x => x.i !== picked).sort((a, b) => a.d - b.d).slice(0, 2).map(x => x.i);
  const add = () => { const t = input.trim(); if (t && !texts.includes(t)) { setMine([...mine, t]); setPicked(texts.length); } setInput(''); };
  return (
    <Figure
      controls={<>
        <input className="field" style={{ flex: 1, minWidth: 200 }} placeholder="Add your own phrase, e.g. holiday pay" value={input}
          onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} />
        <button className="btn outline sm" onClick={add}><Plus />Add to the map</button>
      </>}
      caption={<>Similar meanings land close together, even with no words in common. Click a phrase to see its neighbours. (Squeezed from {data?.dims.toLocaleString() ?? '2,560'} numbers to 2, so roughly.)</>}>
      {error ? <ErrorNote error={error} what="embedding model" /> : (
        <svg viewBox={`0 0 ${W} ${H}`} style={{ minHeight: 260 }}>
          {picked !== null && pts[picked] && near.map(i => <line key={i} x1={pts[picked]![0]} y1={pts[picked]![1]} x2={pts[i]![0]} y2={pts[i]![1]} stroke="var(--muted-foreground)" strokeDasharray="3 3" />)}
          {pts.map(([x, y], i) => {
            const on = i === picked, close = near.includes(i);
            return (
              <g key={texts[i]} onClick={() => setPicked(i)} style={{ cursor: 'pointer', transition: 'transform .5s' }} transform={`translate(${x} ${y})`}>
                <circle r={on ? 6 : 4.5} fill={on || close ? 'var(--foreground)' : 'var(--background)'} stroke="var(--foreground)" strokeWidth={1.5} />
                <text x={labels[i]?.[0] ?? 9} y={labels[i]?.[1] ?? 4} fontSize={12.5} fill={on || close || picked === null ? 'var(--foreground)' : 'var(--muted-foreground)'} fontWeight={on ? 600 : 400}>{texts[i]}{i >= PHRASES.length ? ' (yours)' : ''}</text>
              </g>
            );
          })}
          {!data && <text x={W / 2} y={H / 2} textAnchor="middle" fill="var(--muted-foreground)" fontSize={13}>Embedding {texts.length} phrases…</text>}
        </svg>
      )}
    </Figure>
  );
}

// ---------- 01 · Search = compare with every sentence, keep the top 3 (live, runs when asked) ----------
export function Scan() {
  const [q, setQ] = useState('How many vacation days do I get?');
  const [asked, setAsked] = useState<string | null>(null);
  const { data, error } = useApi<{ scores: number[]; calls: Call[] }>('/api/viz/scores', asked === null ? null : { question: asked, texts: SENTENCES }, 0);
  const run = useRun(4, [500, 1500, 800, 500], !!data || !!error, 0);
  const [seen, setSeen] = useState(0); // during "compare", scores appear one sentence at a time
  useEffect(() => { if (run.at !== 1) { setSeen(run.at > 1 ? SENTENCES.length : 0); return; } if (seen >= SENTENCES.length) return; const t = setTimeout(() => setSeen(seen + 1), 65); return () => clearTimeout(t); }, [run.at, seen]);
  const go = () => { setAsked(q); setSeen(0); run.run(); };
  const rows = SENTENCES.map((text, i) => ({ text, i, score: data?.scores[i] ?? 0 }));
  const ranked = [...rows].sort((a, b) => b.score - a.score);
  const top = run.done ? ranked.slice(0, 3).map(r => r.i) : [];
  const shown = run.at >= 2 && data ? ranked : rows;
  const min = data ? Math.min(...data.scores) - 0.02 : 0, max = data ? Math.max(...data.scores) : 1;
  return (
    <Figure
      controls={<input className="field" style={{ flex: 1, minWidth: 220 }} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && !run.running && go()} />}
      caption={run.done ? <>Compared with <b>all 20</b> sentences. The <b>top 3</b> go to the LLM. Try “Can I bring my dog?”: nothing matches, so every score stays low.</>
        : <>Type a question and press <b>Search</b>. Nothing is scored until you do.</>}
      behind={run.done && <Calls calls={data?.calls} />}>
      <RunBar stages={['Question → numbers', `Compare with all 20${run.at === 1 ? ` (${seen}/20)` : ''}`, 'Sort by score', 'Keep the top 3']} run={{ ...run, run: go }} label="Search" disabled={!q.trim()} />
      {error ? <ErrorNote error={error} what="embedding model" /> : (
        <div style={{ display: 'grid', gap: 3 }}>
          {shown.map(r => {
            const isTop = top.includes(r.i), scored = run.at > 1 || (run.at === 1 && r.i < seen);
            return (
              <div key={r.text} className={`${run.at >= 2 ? 'rise' : ''} ${run.done && !isTop ? 'faint' : ''}`} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 40px', gap: 10, alignItems: 'center', fontSize: 12.5 }}>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: isTop ? 600 : 400 }}>{isTop ? `→ ${r.text}` : r.text}</span>
                {scored ? <Bar value={(r.score - min) / (max - min || 1)} dim={!isTop} /> : <span />}
                <span className="mono muted">{scored ? r.score.toFixed(2) : '…'}</span>
              </div>
            );
          })}
        </div>
      )}
    </Figure>
  );
}

// ---------- 01 · hit@1, recall@5, MRR from where the right answer landed ----------
// Six of the real rows: two found first, two found second, two missed.
const SHOWN = [0, 1, 5, 6, 8, 9].map(i => real.ranks[i]!);

export function Metrics({ arg }: { arg?: string }) {
  const recallOnly = arg === 'recall'; // chapter 4: only recall@5 is taught yet
  const [ranks, setRanks] = useState<(number | null)[]>(SHOWN.map(r => r.rank));
  const n = ranks.length;
  const hit1 = ranks.filter(r => r === 0).length / n;
  const recall5 = ranks.filter(r => r !== null && r < 5).length / n;
  const mrr = ranks.reduce((s: number, r) => s + (r === null ? 0 : 1 / (r + 1)), 0) / n;
  const set = (i: number, r: number | null) => setRanks(ranks.map((x, j) => (j === i ? r : x)));
  return (
    <Figure
      caption={recallOnly
        ? <>Six real questions and where search put the right sentence. <b>Click a square</b> to move it.</>
        : <>The same six questions. <b>Click another square</b> and watch the three numbers move differently: recall@5 only changes when a chunk enters or leaves the top 5; hit@1 only when it becomes or stops being first; MRR with every step up or down.</>}>
      <div className="stats" style={{ marginBottom: 14 }}>
        <div><span>recall@5 · in the top 5?</span><b className="num">{recall5.toFixed(2)}</b></div>
        {!recallOnly && <div><span>hit@1 · first?</span><b className="num">{hit1.toFixed(2)}</b></div>}
        {!recallOnly && <div><span>MRR · how high, on average?</span><b className="num">{mrr.toFixed(2)}</b></div>}
        <button className="btn ghost xs" style={{ alignSelf: 'end' }} onClick={() => setRanks(SHOWN.map(r => r.rank))}>Reset</button>
      </div>
      <table style={{ width: '100%' }}>
        <thead><tr><th>Question</th>{[1, 2, 3, 4, 5].map(p => <th key={p} style={{ textAlign: 'center', width: 34 }}>{p}</th>)}<th style={{ width: 64 }}>missed</th></tr></thead>
        <tbody>{SHOWN.map((row, i) => (
          <tr key={row.q}>
            <td style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 300 }}>{row.q}</td>
            {[0, 1, 2, 3, 4].map(p => (
              <td key={p} style={{ textAlign: 'center', cursor: 'pointer' }} onClick={() => set(i, p)}>
                <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, border: '1px solid var(--border-strong)', background: ranks[i] === p ? 'var(--foreground)' : 'transparent' }} />
              </td>
            ))}
            <td style={{ textAlign: 'center', cursor: 'pointer' }} onClick={() => set(i, null)}>
              <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, border: '1px solid var(--border-strong)', background: ranks[i] === null || (ranks[i] ?? 0) >= 5 ? 'var(--foreground)' : 'transparent' }} />
            </td>
          </tr>
        ))}</tbody>
      </table>
    </Figure>
  );
}

// ---------- 00 · Three ways to say "close" ----------
// Illustrative: 2 numbers per arrow (real ones have 2,560). Lengths differ on purpose, to show what each way does with length.
type Measure = 'dot' | 'cosine' | 'euclidean';
type V = [number, number];
const ORDER: Measure[] = ['cosine', 'dot', 'euclidean'];
const NAME: Record<Measure, { plain: string; tech: string }> = {
  cosine: { plain: 'Same direction', tech: 'cosine' },
  dot: { plain: 'Direction × length', tech: 'dot product' },
  euclidean: { plain: 'Tips close together', tech: 'Euclidean' },
};
const measureOptions = ORDER.map(m => [m, `${NAME[m].plain} · ${NAME[m].tech}`] as [Measure, string]);
const polar = (deg: number, len: number): V => [len * Math.cos((deg * Math.PI) / 180), len * Math.sin((deg * Math.PI) / 180)];
const unitOf = (v: V): V => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
const scoreBy = (m: Measure, q: V, c: V) => {
  const dot = q[0] * c[0] + q[1] * c[1];
  return m === 'dot' ? dot : m === 'cosine' ? dot / (Math.hypot(...q) * Math.hypot(...c)) : Math.hypot(q[0] - c[0], q[1] - c[1]);
};
const rankBy = <T extends { v: V }>(m: Measure, q: V, items: T[]) =>
  items.map(c => ({ c, s: scoreBy(m, q, c.v) })).sort((x, y) => (m === 'euclidean' ? x.s - y.s : y.s - x.s));

// ---------- 00 · Which way of measuring fits which real job ----------
type Case = { name: string; ask: string; axes: [string, string]; me: string; q: V; items: { name: string; v: V }[]; right: Measure; why: string; used: string };
const CASES: Record<string, Case> = {
  text: {
    name: 'Searching text', ask: 'Is coffee free?', axes: ['about coffee', 'about other things'], me: 'question', q: [1, 0.25],
    items: [
      { name: '“Coffee is free on every floor.”', v: [0.3, 0.075] },
      { name: '“Tea and snacks are in the kitchen.”', v: [0.75, 0.6] },
      { name: 'The 60-page office guide (coffee, desks, parking…)', v: [1.4, 1.5] },
      { name: '“Parking costs €5 a day.”', v: [0.1, 0.9] },
    ],
    right: 'cosine',
    why: 'A short sentence and a long guide can be about the same thing. Only the topic (the direction) should count, not the length.',
    used: 'Searching documents and RAG, like this course. Most text embedding models, ours included, are made for it.',
  },
  films: {
    name: 'Recommending films', ask: 'What should I watch next?', axes: ['action', 'romance'], me: 'you', q: [0.9, 0.3],
    items: [
      { name: 'An action hit, loved by millions', v: [1.9, 0.55] },
      { name: 'An action film with 2 stars', v: [0.45, 0.15] },
      { name: 'A romantic comedy hit', v: [0.45, 1.8] },
    ],
    right: 'dot',
    why: 'Direction is the kind of film; length is how much people liked it. You want both: your kind of film, and a good one.',
    used: '“You might also like” on streaming and shopping sites.',
  },
  sizes: {
    name: 'Picking a T-shirt size', ask: 'Which size fits me? (175 cm, 70 kg)', axes: ['height', 'weight'], me: 'you', q: [1.75, 0.7],
    items: [
      { name: 'Size M · 172 cm, 68 kg', v: [1.72, 0.68] },
      { name: 'Kids’ L · 140 cm, 56 kg', v: [1.4, 0.56] },
      { name: 'Size XL · 195 cm, 95 kg', v: [1.95, 0.95] },
    ],
    right: 'euclidean',
    why: 'Here the numbers are real sizes. Kids’ L has your exact proportions (same direction) but is far too small. Only the distance between the tips sees that M fits.',
    used: 'Anything with real measurements: suggesting a size, grouping customers by age and spending.',
  },
};
const letter = (i: number) => String.fromCharCode(65 + i);

export function MeasureUses() {
  const [k, setK] = useState<keyof typeof CASES>('text');
  const run = useRun(4, [900, 900, 900, 600]);
  const c = CASES[k]!;
  const W = 380, H = 230, O = [34, 206] as const;
  const xs = [c.q, ...c.items.map(i => i.v)];
  const S = Math.min((W - 60) / Math.max(...xs.map(v => v[0])), (H - 40) / Math.max(...xs.map(v => v[1])));
  const px = (v: V) => [O[0] + v[0] * S, O[1] - v[1] * S] as const;
  const pick = (m: Measure) => c.items.indexOf(rankBy(m, c.q, c.items)[0]!.c);
  const good = run.done ? pick(c.right) : -1;
  return (
    <Figure
      controls={<Seg value={k} onChange={v => { setK(v); run.reset(); }} options={Object.entries(CASES).map(([id, x]) => [id, x.name] as [keyof typeof CASES, string])} />}
      caption={run.done ? <><b>Why:</b> {c.why} <b>Used for:</b> {c.used}</> : <>Which one would you pick? Then press <b>Measure</b> and watch each way of measuring choose.</>}>
      <RunBar stages={ORDER.map(m => NAME[m].plain).concat('Which was right?')} run={run} label="Measure" />
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1.1fr', alignItems: 'center' }} key={k}>
        <svg viewBox={`0 0 ${W} ${H}`}>
          <line x1={O[0]} y1={O[1]} x2={W - 6} y2={O[1]} stroke="var(--border-strong)" /><line x1={O[0]} y1={O[1]} x2={O[0]} y2={8} stroke="var(--border-strong)" />
          <text x={W - 6} y={O[1] + 16} fontSize={10.5} textAnchor="end" fill="var(--muted-foreground)">{c.axes[0]} →</text>
          <text x={O[0] + 6} y={14} fontSize={10.5} fill="var(--muted-foreground)">↑ {c.axes[1]}</text>
          {c.items.map((it, i) => {
            const [x, y] = px(it.v), on = i === good;
            return <g key={it.name} className="rise">
              <line x1={O[0]} y1={O[1]} x2={x} y2={y} stroke={on ? 'var(--foreground)' : 'var(--muted-foreground)'} strokeWidth={on ? 2 : 1.3} />
              <circle cx={x} cy={y} r={4} fill={on ? 'var(--foreground)' : 'var(--background)'} stroke="var(--foreground)" strokeWidth={1.4} />
              <text x={x + 7} y={y + (i % 2 ? 13 : -5)} fontSize={11.5} fontWeight={600} fill="var(--foreground)">{letter(i)}</text>
            </g>;
          })}
          {(() => { const [x, y] = px(c.q); return <g><line x1={O[0]} y1={O[1]} x2={x} y2={y} stroke="var(--foreground)" strokeWidth={3} /><circle cx={x} cy={y} r={6.5} fill="var(--foreground)" /><text x={x - 9} y={y - 9} fontSize={11.5} fontWeight={600} textAnchor="end" fill="var(--foreground)">{c.me}</text></g>; })()}
        </svg>
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="doc"><b>{c.ask}</b>{c.items.map((it, i) => <div key={it.name} className="muted" style={{ fontSize: 12 }}><b style={{ color: 'var(--foreground)' }}>{letter(i)}</b> {it.name}</div>)}</div>
          <div style={{ display: 'grid', gap: 4 }}>
            {ORDER.map((m, i) => (
              <div key={m} className={run.done && m !== c.right ? 'muted' : ''} style={{ display: 'grid', gridTemplateColumns: '1fr 28px 56px', gap: 8, fontSize: 12.5, fontWeight: run.done && m === c.right ? 600 : 400 }}>
                <span>{NAME[m].plain} <span className="muted" style={{ fontWeight: 400 }}>· {NAME[m].tech}</span></span>
                <span className={run.at > i ? 'rise' : 'muted'}>{run.at > i ? `→ ${letter(pick(m))}` : '…'}</span><span>{run.done ? (m === c.right ? '✓ right' : '✗') : ''}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Figure>
  );
}

// ---------- 00 · Watch a search: the question's arrow against every chunk's arrow ----------
const CHUNKS: { id: string; text: string; v: V }[] = [
  { id: 'A', text: 'Full-time staff get 25 vacation days a year.', v: polar(41, 1) },
  { id: 'B', text: 'Vacation: see the leave policy.', v: polar(46, 0.3) },
  { id: 'C', text: 'Unused days carry over until 31 March.', v: polar(58, 1) },
  { id: 'D', text: 'Public holidays are listed on the intranet.', v: polar(72, 1) },
  { id: 'E', text: 'Employee handbook, all 40 pages in one chunk.', v: polar(86, 1.9) },
  { id: 'F', text: "Sick leave needs a doctor's note after 3 days.", v: polar(112, 1) },
  { id: 'G', text: 'Badge in at the car park gate.', v: polar(160, 1) },
];

export function VectorSearch() {
  const [m, setM] = useState<Measure>('cosine');
  const [unit, setUnit] = useState(false);
  const [rawQ, setQ] = useState<V>(polar(36, 1));
  const [scanned, setScanned] = useState(-1); // -1 = not searched yet
  const [focus, setFocus] = useState<string | null>(null);
  const N = CHUNKS.length, done = scanned >= N;
  // Score one chunk at a time, then sort.
  useEffect(() => { if (scanned < 0 || done) return; const t = setTimeout(() => setScanned(scanned + 1), scanned === 0 ? 700 : 600); return () => clearTimeout(t); }, [scanned, done]);
  const q = unit ? unitOf(rawQ) : rawQ;
  const chunks = CHUNKS.map(c => ({ ...c, v: unit ? unitOf(c.v) : c.v }));
  const W = 330, H = 250, O = [150, 238] as const, S = 116;
  const px = (v: V) => [O[0] + v[0] * S, O[1] - v[1] * S] as const;
  const drag = useDrag((_, x, y) => {
    let v: V = [(x - O[0]) / S, Math.max(0.08, (O[1] - y) / S)];
    const l = Math.hypot(...v);
    if (l > 1.9) v = [(v[0] * 1.9) / l, (v[1] * 1.9) / l];
    setQ(v);
  });
  const ranked = rankBy(m, q, chunks);
  const top3 = done ? ranked.slice(0, 3).map(r => r.c.id) : [];
  const current = !done ? (scanned > 0 ? chunks[scanned - 1] : undefined) : chunks.find(c => c.id === (focus ?? ranked[0]!.c.id));
  const [qx, qy] = px(q), ang = (v: V) => Math.atan2(v[1], v[0]);
  const arc = (r: number, t: number) => `${O[0] + r * Math.cos(t)} ${O[1] - r * Math.sin(t)}`;
  const all = ranked.map(r => r.s), lo = Math.min(...all), hi = Math.max(...all);
  const closeness = (s: number) => (m === 'euclidean' ? (hi - s) : (s - lo)) / (hi - lo || 1); // longer bar = closer, for all three
  const rows = done ? ranked : chunks.map(c => ({ c, s: scoreBy(m, q, c.v) }));
  const stage = scanned < 0 ? -1 : !done ? (scanned === 0 ? 0 : 1) : 2;
  const again = () => { setFocus(null); if (scanned >= 0) setScanned(0); };
  const says = unit ? <>Every arrow the same length, like our model's: <b>all three ways give the same top 3</b>. Switch between them and see.</>
    : { cosine: <>It only looks at <b>where each arrow points</b> (the arc). Short B and long E are judged by their topic, not their size. A, B and C win.</>,
        dot: <><b>Long arrows score more</b> (the shaded part). The 40-page handbook E wins, though it's about everything. The short, on-topic B drops out.</>,
        euclidean: <>A ruler between the tips. B is on topic but <b>short</b>, so its tip is far away: it drops out of the top 3.</> }[m];
  return (
    <Figure
      controls={<>
        <Seg value={m} onChange={v => { setM(v); again(); }} options={measureOptions} />
        <Seg value={unit ? 'u' : 'r'} onChange={v => { setUnit(v === 'u'); again(); }} options={[['r', 'Different lengths'], ['u', 'Same length (our model)']]} />
        <button className="btn default sm" onClick={() => { setFocus(null); setScanned(0); }} disabled={stage === 0 || stage === 1}>{done ? <RotateCcw /> : <Play />}{done ? 'Search again' : 'Search'}</button>
      </>}
      caption={done ? <>{says} Drag the question's arrow and watch the order change.</> : <>Pick a measure, then press <b>Search</b>.</>}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {['1. Question → arrow', `2. Compare with each chunk${stage === 1 ? ` (${scanned}/${N})` : ''}`, '3. Sort', '4. Keep the top 3'].map((t, i) => {
          const on = (stage === 0 && i === 0) || (stage === 1 && i === 1) || (stage === 2 && i >= 2);
          return <span key={t} className="tok" style={{ background: on ? 'var(--foreground)' : 'var(--background)', color: on ? 'var(--background)' : 'var(--muted-foreground)' }}>{t}</span>;
        })}
      </div>
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1.15fr', alignItems: 'start' }}>
        <svg viewBox={`0 0 ${W} ${H}`} {...drag.svgProps}>
          <line x1={10} y1={O[1]} x2={W - 10} y2={O[1]} stroke="var(--border-strong)" />
          {unit && <circle cx={O[0]} cy={O[1]} r={S} fill="none" stroke="var(--border-strong)" strokeDasharray="3 4" />}
          {m === 'dot' && current && (() => {
            const u = unitOf(q), p = scoreBy('dot', u, current.v), [sx, sy] = px([u[0] * p, u[1] * p]), [cx, cy] = px(current.v);
            return <g>
              <line x1={O[0]} y1={O[1]} x2={O[0] + u[0] * S * 2.1} y2={O[1] - u[1] * S * 2.1} stroke="var(--border-strong)" strokeDasharray="2 4" />
              <line x1={cx} y1={cy} x2={sx} y2={sy} stroke="var(--muted-foreground)" strokeDasharray="3 3" />
              <line x1={O[0]} y1={O[1]} x2={sx} y2={sy} stroke="var(--foreground)" strokeWidth={7} opacity={0.2} strokeLinecap="round" />
            </g>;
          })()}
          {m === 'cosine' && current && (() => { const a = ang(q), b = ang(current.v); return <path d={`M ${arc(40, Math.min(a, b))} A 40 40 0 0 0 ${arc(40, Math.max(a, b))}`} fill="none" stroke="var(--foreground)" strokeWidth={2} />; })()}
          {m === 'euclidean' && current && (() => { const [cx, cy] = px(current.v); return <line x1={qx} y1={qy} x2={cx} y2={cy} stroke="var(--foreground)" strokeWidth={1.6} strokeDasharray="5 4" />; })()}
          {chunks.map((c, i) => {
            const [x, y] = px(c.v), on = current?.id === c.id, lit = on || top3.includes(c.id);
            const [lx, ly] = [x + Math.cos(ang(c.v)) * 13, y - Math.sin(ang(c.v)) * 13 + 4];
            return (
              <g key={c.id} style={{ cursor: done ? 'pointer' : 'default' }} opacity={done || i < scanned ? 1 : 0.35} onClick={() => done && setFocus(c.id)}>
                <line x1={O[0]} y1={O[1]} x2={x} y2={y} stroke={lit ? 'var(--foreground)' : 'var(--muted-foreground)'} strokeWidth={on ? 2.2 : 1.3} />
                <circle cx={x} cy={y} r={on ? 5.5 : 4} fill={lit ? 'var(--foreground)' : 'var(--background)'} stroke={lit ? 'var(--foreground)' : 'var(--muted-foreground)'} strokeWidth={1.5} />
                <text x={lx} y={ly} fontSize={12} fontWeight={lit ? 700 : 500} textAnchor="middle" fill={lit ? 'var(--foreground)' : 'var(--muted-foreground)'}>{c.id}</text>
              </g>
            );
          })}
          <line x1={O[0]} y1={O[1]} x2={qx} y2={qy} stroke="var(--foreground)" strokeWidth={3.2} />
          <circle cx={qx} cy={qy} r={8} fill="var(--foreground)" {...drag.handle('q')} />
          <text x={qx + 11} y={qy + 16} fontSize={12} fontWeight={600} fill="var(--foreground)">question</text>
        </svg>
        <div>
          <div className="doc" style={{ marginBottom: 8, fontSize: 12.5 }}><b>How many vacation days do I get?</b></div>
          <div style={{ display: 'grid', gap: 3 }}>
            {rows.map((r, i) => {
              const scored = done || CHUNKS.findIndex(c => c.id === r.c.id) < scanned, isTop = top3.includes(r.c.id), on = current?.id === r.c.id;
              return (
                <div key={r.c.id}>
                  {done && i === 3 && <div className="muted" style={{ borderTop: '1px dashed var(--border-strong)', margin: '4px 0', fontSize: 10.5 }}>the model reads only the 3 above</div>}
                  <div onClick={() => done && setFocus(r.c.id)} className={`${done ? 'rise' : ''} ${scored && (isTop || on || !done) ? '' : 'faint'}`}
                    style={{ display: 'grid', gridTemplateColumns: '14px 1fr 70px', gap: 8, alignItems: 'center', fontSize: 12, cursor: done ? 'pointer' : 'default', fontWeight: isTop || on ? 600 : 400 }}>
                    <span>{r.c.id}</span><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.c.text}</span>
                    {scored ? <Bar value={closeness(r.s)} dim={!isTop && !on} /> : <span className="mono muted">…</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Figure>
  );
}
