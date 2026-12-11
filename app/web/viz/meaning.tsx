// Chapter 4: search by meaning. A whole text becomes one vector; "close" is measured; search compares with everything.
// Each visual is a short walk (Next ›), one idea per step. They run offline: the first uses the stand-in model from toyembed.ts
// (labelled Simulated), the others small made-up vectors (labelled Illustration). The maths on them is real.
import { useEffect, useRef, useState } from 'react';
import { SENTENCES } from '../../../modules/04-vectors-and-similarity/sentences.ts';
import { cosine, dot, length as norm, seeded } from '../../../lib/tiny.ts';
import { Bar, Kind, Seg, Walk } from './kit.tsx';
import { cos, MEANINGS, STOP, toyEmbed } from './toyembed.ts';

const f2 = (n: number) => n.toFixed(2);
const rad = (d: number) => (d * Math.PI) / 180;
const dirOf = (v: number[]) => ((Math.atan2(v[1]!, v[0]!) * 180) / Math.PI + 360) % 360;
const Bubble = ({ children, dark }: { children: React.ReactNode; dark?: boolean }) =>
  <div className="doc" style={{ fontSize: 14, padding: '7px 12px', ...(dark ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;
/** A vector drawn as a strip of shaded cells: a picture of "a list of numbers". */
function Strip({ seed, n = 28, more = '2,560 numbers' }: { seed: number; n?: number; more?: string }) {
  const r = seeded(seed);
  return <span style={{ display: 'inline-flex', gap: 1.5, alignItems: 'center' }}>
    {Array.from({ length: n }, (_, i) => <i key={i} style={{ width: 5, height: 16, borderRadius: 1, background: 'var(--foreground)', opacity: 0.12 + r() * 0.85 }} />)}
    {more && <span className="mono muted" style={{ fontSize: 11, marginLeft: 6 }}>… {more}</span>}
  </span>;
}

function Arrow({ x0, y0, x, y, w = 1.5, faint, label, dashed }: { x0: number; y0: number; x: number; y: number; w?: number; faint?: boolean; label?: string; dashed?: boolean }) {
  const a = Math.atan2(y - y0, x - x0), dx = Math.cos(a), dy = Math.sin(a);
  const head = `${x},${y} ${x - dx * 10 - dy * 4.5},${y - dy * 10 + dx * 4.5} ${x - dx * 10 + dy * 4.5},${y - dy * 10 - dx * 4.5}`;
  return <g opacity={faint ? 0.22 : 1} style={{ transition: 'opacity .3s' }}>
    <line x1={x0} y1={y0} x2={x - dx * 8} y2={y - dy * 8} stroke="var(--foreground)" strokeWidth={w} strokeDasharray={dashed ? '6 4' : undefined} />
    <polygon points={head} fill="var(--foreground)" />
    {label && <text x={x + dx * 10} y={y + dy * 10 + 4} fontSize={13} textAnchor={dx > 0.35 ? 'start' : dx < -0.35 ? 'end' : 'middle'} fill="var(--foreground)">{label}</text>}
  </g>;
}

// ================================================================ 1 · Turn a text into numbers
// SIMULATED: the stand-in embedding model (toyembed.ts, also used in chapter 5). Its first numbers have names: each
// counts the words about one idea, so a beginner can read them. The real model's 2,560 numbers have no names.
const LEO = 'How many days off do I get?';
const TEXTS: [string, string][] = [['Leo\'s question', LEO], ['Annual leave', SENTENCES[0]!], ['Parking', SENTENCES[15]!], ['Doctor\'s note', SENTENCES[4]!]];
const SHOWN = ['time off', 'how much', 'sick', 'parking', 'pay', 'people'].map(name => ({ name, i: MEANINGS.findIndex(([n]) => n === name) }));
const wordsOf = (t: string) => new Set((t.toLowerCase().match(/[a-z]+/g) ?? []).filter(w => w.length > 2 && !STOP.has(w)));
const LONG = SENTENCES.slice(0, 3).join(' ');
const SIZES: [string, string][] = [['short', 'Days off?'], ['question', LEO], ['long', LONG]];

const TextCard = ({ children, dark }: { children: React.ReactNode; dark?: boolean }) =>
  <div className="doc" style={{ fontSize: 14, padding: '10px 14px', lineHeight: 1.45, ...(dark ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;

/** The named numbers of a vector, one row each: name, bar, value. A second vector draws a second bar under the first. */
function Numbers({ v, other }: { v: number[]; other?: number[] }) {
  return <div style={{ display: 'grid', gap: 7, fontSize: 13 }}>
    {SHOWN.map(({ name, i }) => (
      <div key={name} style={{ display: 'grid', gridTemplateColumns: '78px 1fr 40px', gap: 8, alignItems: 'center' }}>
        <span className="muted">{name}</span>
        <div style={{ display: 'grid', gap: 3 }}><Bar value={v[i]!} />{other && <Bar value={other[i]!} dim />}</div>
        <span className="mono" style={{ textAlign: 'right' }}>{f2(v[i]!)}{other && <><br /><span className="muted">{f2(other[i]!)}</span></>}</span>
      </div>))}
  </div>;
}

/** 2,560 small squares, one per number of the real model. */
function Squares({ seed }: { seed: number }) {
  const r = seeded(seed);
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(80, 1fr)', gap: 1, maxWidth: 480 }}>
    {Array.from({ length: 2560 }, (_, i) => <i key={i} style={{ aspectRatio: '1', background: 'var(--foreground)', opacity: 0.08 + r() * 0.8 }} />)}
  </div>;
}

export function TextVector() {
  const [at, setAt] = useState(0);
  const [pick, setPick] = useState('0');
  const [other, setOther] = useState('1');
  const [size, setSize] = useState('short');
  const q = toyEmbed(LEO), b = toyEmbed(TEXTS[Number(other)]![1]);
  const shared = [...wordsOf(LEO)].filter(w => wordsOf(TEXTS[Number(other)]![1]).has(w));
  const sized = SIZES.find(([k]) => k === size)![1];
  const say = [
    <>An <b>embedding model</b> reads a text and gives back a list of numbers: a <b>vector</b>. Pick a text.</>,
    <>Leo says “days off”, the handbook says “annual leave”: <b>different words</b>, <b>almost the same numbers</b>. Now try Parking.</>,
    <>Short or long, every text gets the <b>same count</b> of numbers. The real model gives <b>2,560</b>.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at === 0 ? <Seg value={pick} onChange={setPick} options={TEXTS.map(([name], i) => [String(i), name] as [string, string])} />
        : at === 1 ? <Seg value={other} onChange={setOther} options={TEXTS.slice(1).map(([name], i) => [String(i + 1), name] as [string, string])} />
        : <Seg value={size} onChange={setSize} options={[['short', 'Short'], ['question', 'Leo\'s question'], ['long', 'A paragraph']]} />}
      kinds={at < 2
        ? <><Kind k="simulated" />a small stand-in model whose numbers have names, so you can read them (6 of its 32 shown). <Kind k="computed" />{at === 1 ? 'words in common and the closeness score.' : 'the numbers, from the text you picked.'}</>
        : <><Kind k="fact" />Qwen3-Embedding-4B, the model this course runs: 2,560 numbers per text. <Kind k="illustration" />the shading of the squares.</>}>
      {at === 0 && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 1fr) auto minmax(240px, 1.1fr)', gap: 16, alignItems: 'center' }}>
        <TextCard dark={pick === '0'}>{TEXTS[Number(pick)]![1]}</TextCard>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 4 }}><span className="tag">embedding model</span><span className="muted" style={{ fontSize: 20 }}>→</span></div>
        <div style={{ display: 'grid', gap: 8 }}>
          <Numbers v={toyEmbed(TEXTS[Number(pick)]![1])} />
          <span className="muted" style={{ fontSize: 12 }}>Each number says how much the text is about one thing.</span>
        </div>
      </div>}
      {at === 1 && <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <TextCard dark>{LEO}</TextCard><TextCard>{TEXTS[Number(other)]![1]}</TextCard>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1.2fr) 1fr', gap: 20, alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: 6 }}>
            <Numbers v={q} other={b} />
            <span className="muted" style={{ fontSize: 12 }}>Top bar: Leo's question. Lower bar: the handbook text.</span>
          </div>
          <div style={{ display: 'grid', gap: 12, fontSize: 14 }}>
            <div className="card" style={{ padding: '8px 12px' }}>
              <div className="muted" style={{ fontSize: 12 }}>Matching letters: words in common</div>
              <b>{shared.length ? shared.map(w => `“${w}”`).join(', ') : 'none'}</b>
            </div>
            <div className="card on" style={{ padding: '8px 12px' }}>
              <div className="muted" style={{ fontSize: 12 }}>Matching numbers: how close (1 = same)</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 44px', gap: 8, alignItems: 'center' }}><Bar value={cos(q, b)} /><b className="mono">{f2(cos(q, b))}</b></div>
            </div>
            <span className="muted" style={{ fontSize: 12 }}>Letters can't tell “Annual leave” from “Parking”: both share “days”. The numbers can.</span>
          </div>
        </div>
      </div>}
      {at === 2 && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 1fr) auto minmax(240px, 1.4fr)', gap: 16, alignItems: 'center' }}>
        <div style={{ display: 'grid', gap: 6 }}>
          <TextCard>{sized}</TextCard>
          <span className="muted" style={{ fontSize: 12 }}><b className="mono">{sized.split(/\s+/).length}</b> words</span>
        </div>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 4 }}><span className="tag">embedding model</span><span className="muted" style={{ fontSize: 20 }}>→</span></div>
        <div style={{ display: 'grid', gap: 6 }}>
          <Squares seed={SIZES.findIndex(([k]) => k === size) + 7} />
          <span className="muted" style={{ fontSize: 12 }}><b className="mono">2,560</b> numbers, one square each, whatever the length. They have no names: the model learned them by reading billions of sentences.</span>
        </div>
      </div>}
    </Walk>
  );
}

// ================================================================ 2 · How close? Three ways to measure
const MO = { x: 90, y: 230 }, MS = 120;
const toPx = (v: number[]) => [MO.x + v[0]! * MS, MO.y - v[1]! * MS] as const;
const Q = [Math.cos(rad(38)), Math.sin(rad(38))]; // the question: length 1

export function Measures() {
  const [at, setAt] = useState(0);
  const [b, setB] = useState<number[]>([1.55 * Math.cos(rad(18)), 1.55 * Math.sin(rad(18))]);
  const dragging = useRef(false), svg = useRef<SVGSVGElement>(null);
  const shown = at === 3 ? [b[0]! / norm(b), b[1]! / norm(b)] : b;
  const vals = { cosine: cosine(Q, shown), dot: dot(Q, shown), euclid: Math.hypot(Q[0]! - shown[0]!, Q[1]! - shown[1]!) };
  const point = (e: React.PointerEvent) => {
    const m = svg.current?.getScreenCTM(); if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const v = [(p.x - MO.x) / MS, Math.max(0.05, (MO.y - p.y) / MS)];
    if (norm(v) > 0.15) setB(v);
  };
  const say = [
    <><b>Cosine</b>: only the <b>angle</b> counts. 1 = same direction. Length is ignored.</>,
    <><b>Dot product</b>: angle × length. A <b>longer</b> arrow scores more, even on the same topic.</>,
    <><b>Euclidean</b>: a ruler between the two tips. <b>Smaller</b> is closer; 0 = the same point.</>,
    <>Our model makes every vector <b>length 1</b>. Then all three put texts in the same order. We use <b>cosine</b>.</>,
  ];
  const [qx, qy] = toPx(Q), [bx, by] = toPx(shown), aq = dirOf(Q), ab = dirOf(shown);
  const proj = dot(Q, shown), [px, py] = toPx([Q[0]! * proj, Q[1]! * proj]);
  const rows: [string, string, number, number][] = [['Cosine', 'angle only', vals.cosine, 0], ['Dot product', 'angle × length', vals.dot, 1], ['Euclidean', 'distance between tips', vals.euclid, 2]];
  return (
    <Walk say={say} at={at} onAt={setAt}
      kinds={<><Kind k="illustration" />2-number arrows; real ones have 2,560. <Kind k="computed" />the three measures, live. <b>Drag the sentence's arrow.</b></>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 230px', gap: 14, alignItems: 'center' }}>
        <svg ref={svg} viewBox="60 20 330 230" style={{ touchAction: 'none', userSelect: 'none', cursor: 'crosshair', maxHeight: 280 }}
          onPointerDown={e => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); point(e); }}
          onPointerMove={e => dragging.current && point(e)} onPointerUp={() => { dragging.current = false; }}>
          <line x1={70} y1={MO.y} x2={385} y2={MO.y} stroke="var(--border-strong)" />
          <line x1={MO.x} y1={MO.y} x2={MO.x} y2={26} stroke="var(--border-strong)" />
          {at === 3 && <circle cx={MO.x} cy={MO.y} r={MS} fill="none" stroke="var(--border-strong)" strokeDasharray="3 4" />}
          {at === 0 && <path d={`M${MO.x + 46 * Math.cos(rad(ab))} ${MO.y - 46 * Math.sin(rad(ab))} A 46 46 0 0 0 ${MO.x + 46 * Math.cos(rad(aq))} ${MO.y - 46 * Math.sin(rad(aq))}`} fill="none" stroke="var(--foreground)" strokeWidth={2} />}
          {at === 1 && <g>
            <line x1={bx} y1={by} x2={px} y2={py} stroke="var(--muted-foreground)" strokeDasharray="3 3" />
            <line x1={MO.x} y1={MO.y} x2={px} y2={py} stroke="var(--foreground)" strokeWidth={8} opacity={0.22} strokeLinecap="round" />
          </g>}
          {at === 2 && <line x1={qx} y1={qy} x2={bx} y2={by} stroke="var(--foreground)" strokeWidth={2} strokeDasharray="5 4" />}
          <Arrow x0={MO.x} y0={MO.y} x={qx} y={qy} w={2.6} label="question" />
          <Arrow x0={MO.x} y0={MO.y} x={bx} y={by} w={2} label="sentence" />
        </svg>
        <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
          {rows.map(([name, how, v, i]) => (
            <div key={name} className={`card ${at === i ? 'on' : ''}`} style={{ opacity: at === i || at === 3 ? 1 : 0.4, padding: '6px 10px', transition: 'opacity .3s' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{name}</b><b className="mono">{f2(v)}</b></div>
              <div className="muted" style={{ fontSize: 11.5 }}>{how}</div>
            </div>))}
          <span className="muted" style={{ fontSize: 12 }}>sentence length: <b className="mono">{f2(norm(shown))}</b></span>
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ 3 · Search: compare the question with every sentence, keep the top 3
// ILLUSTRATION: small made-up vectors: one number per topic, plus a few numbers of "everything else" that differ per text,
// as real ones do. So the scores are believable and checkable. Real vectors have 2,560 numbers and no named topics.
const TOPICS = ['time off', 'amount', 'health', 'money', 'travel', 'computers', 'parking', 'cars', 'office', 'company', 'animals'];
const T = (seed: number, o: Partial<Record<string, number>>) => { const r = seeded(seed); return [...TOPICS.map(t => 0.15 + (o[t] ?? 0)), ...Array.from({ length: 8 }, () => r() * 0.55)]; };
const SENT_VECS = [
  { 'time off': 1, amount: 0.6 }, { 'time off': 0.8, amount: 0.3 }, { 'time off': 0.7, company: 0.2 }, { health: 0.9, 'time off': 0.3 },
  { health: 1, 'time off': 0.2, amount: 0.2 }, { 'time off': 0.8, health: 0.2, amount: 0.3 }, { office: 0.8, 'time off': 0.2 }, { money: 0.7, office: 0.6 },
  { travel: 0.8, money: 0.6 }, { travel: 0.9, money: 0.5 }, { computers: 1 }, { computers: 1 },
  { money: 0.8, company: 0.3 }, { company: 0.9 }, { money: 1 }, { parking: 1, cars: 0.5 },
  { parking: 0.7, cars: 1 }, { money: 0.5, company: 0.7 }, { company: 1 }, { office: 1 },
].map((o, i) => T(i + 1, o));
const QUESTIONS: [string, number[]][] = [
  ['How many days off do I get?', T(101, { 'time off': 1, amount: 0.7 })],
  ['Can I park my electric car?', T(102, { parking: 0.8, cars: 1 })],
  ["Do I need a doctor's note?", T(103, { health: 1 })],
  ['Can I bring my dog?', T(104, { animals: 1, office: 0.3 })],
];

export function SearchAll() {
  const [at, setAt] = useState(0);
  const [q, setQ] = useState('0');
  const [seen, setSeen] = useState(0);
  const [question, qv] = QUESTIONS[Number(q)]!;
  useEffect(() => { setSeen(at === 2 ? 0 : at > 2 ? SENTENCES.length : 0); }, [at, q]);
  useEffect(() => { if (at !== 2 || seen >= SENTENCES.length) return; const t = setTimeout(() => setSeen(s => s + 1), 70); return () => clearTimeout(t); }, [at, seen]);
  const rows = SENTENCES.map((text, i) => ({ text, i, s: cosine(qv, SENT_VECS[i]!) }));
  const shown = at >= 3 ? [...rows].sort((a, b) => b.s - a.s) : rows;
  const say = [
    <><b>Ahead of time:</b> embed every sentence once and keep its vector. Here, 20 sentences from Simform's handbook.</>,
    <>Leo asks. <b>Embed the question</b> the same way.</>,
    <><b>Compare</b> the question's vector with <b>every</b> sentence's: one cosine each.</>,
    <><b>Sort</b> and keep the <b>top 3</b>: they go to the LLM. Try another question{q === '3' ? ': nothing is about dogs, so every score stays low' : ''}.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at >= 1 && <Seg value={q} onChange={setQ} options={QUESTIONS.map(([t], i) => [String(i), t] as [string, string])} />}
      kinds={<><Kind k="illustration" />small made-up vectors, one number per topic. <Kind k="computed" />the cosines, the sort. Step 04 runs this with the real model.</>}>
      {at >= 1 && <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}><Bubble dark>{question}</Bubble><Strip seed={Number(q) + 40} n={20} more="" /></div>}
      <div style={{ display: 'grid', gap: 3 }}>
        {shown.map((r, k) => {
          const scored = at > 2 || (at === 2 && r.i < seen), top = at >= 3 && k < 3;
          return <div key={r.i}>
            {at >= 3 && k === 3 && <div className="muted" style={{ borderTop: '1px dashed var(--border-strong)', margin: '4px 0', fontSize: 11 }}>below: not sent to the LLM</div>}
            <div className={at >= 3 && !top ? 'faint' : ''} style={{ display: 'grid', gridTemplateColumns: '1fr 70px 110px 38px', gap: 10, alignItems: 'center', fontSize: 12.5, fontWeight: top ? 600 : 400 }}>
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.text}</span>
              <Strip seed={r.i + 100} n={12} more="" />
              {scored ? <Bar value={(r.s - 0.3) / 0.7} dim={!top} /> : <span />}
              <span className="mono muted">{scored ? f2(r.s) : at === 2 ? '…' : ''}</span>
            </div>
          </div>;
        })}
      </div>
    </Walk>
  );
}
