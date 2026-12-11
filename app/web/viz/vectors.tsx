// Chapter 1: vectors, the basics. Why words must become numbers, what a vector is, words as vectors, and how close two are.
// Each visual is a short walk (Next ›): one idea per step, one line of text per step.
// No model needed: they run lib/before.ts and lib/vectors.ts in the browser, the same code the step files run.
import { useRef, useState, type ReactNode } from 'react';
import { keywordSearch, SECTIONS } from '../../../lib/before.ts';
import { seeded } from '../../../lib/tiny.ts';
import {
  BYTES_PER_NUMBER, COLOURS, cosine, direction, idGap, idOf, length as norm, oneHot, QWEN_NUMBERS, QWEN_TOKENS, SCALES, SCORED, shared, SIZES, stored, toLength1, WORDS,
} from '../../../lib/vectors.ts';
import { Bar, Kind, Range, Walk } from './kit.tsx';

const f2 = (n: number) => n.toFixed(2);
const fmt = (n: number) => n.toLocaleString('en');
const rad = (d: number) => (d * Math.PI) / 180;
const Bubble = ({ children, dark }: { children: ReactNode; dark?: boolean }) =>
  <div className="doc" style={{ fontSize: 14, padding: '8px 12px', ...(dark ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;
/** A vector drawn as a strip of shaded cells: a picture of "a list of numbers". */
function Strip({ seed, n = 28, more }: { seed: number; n?: number; more?: string }) {
  const r = seeded(seed);
  return <span style={{ display: 'inline-flex', gap: 1.5, alignItems: 'center' }}>
    {Array.from({ length: n }, (_, i) => <i key={i} style={{ width: 5, height: 16, borderRadius: 1, background: 'var(--foreground)', opacity: 0.12 + r() * 0.85 }} />)}
    {more && <span className="mono muted" style={{ fontSize: 11, marginLeft: 6 }}>… {more}</span>}
  </span>;
}
/** An arrow from (x0, y0) to (x, y), in SVG pixels. */
function Arrow({ x0, y0, x, y, w = 1.5, faint, label, dashed }: { x0: number; y0: number; x: number; y: number; w?: number; faint?: boolean; label?: string; dashed?: boolean }) {
  const a = Math.atan2(y - y0, x - x0), dx = Math.cos(a), dy = Math.sin(a);
  const head = `${x},${y} ${x - dx * 10 - dy * 4.5},${y - dy * 10 + dx * 4.5} ${x - dx * 10 + dy * 4.5},${y - dy * 10 - dx * 4.5}`;
  return <g opacity={faint ? 0.22 : 1} style={{ transition: 'opacity .3s' }}>
    <line x1={x0} y1={y0} x2={x - dx * 8} y2={y - dy * 8} stroke="var(--foreground)" strokeWidth={w} strokeDasharray={dashed ? '6 4' : undefined} />
    <polygon points={head} fill="var(--foreground)" />
    {label && <text x={x + dx * 10} y={y + dy * 10 + 4} fontSize={13} textAnchor={dx > 0.35 ? 'start' : dx < -0.35 ? 'end' : 'middle'} fill="var(--foreground)">{label}</text>}
  </g>;
}

// ================================================================ 1 · The problem: search matches letters, not meaning
const QUESTION = 'How many days off do I get?';
const ANSWER = SECTIONS.find(s => s.heading === 'Annual leave')!;
/** Ways people ask for the same thing. Illustration: the words are picked by hand; the < 20% is the published finding. */
const WAYS = ['days off', 'vacation days', 'time off', 'holiday', 'PTO', 'annual leave'];

export function MatchLetters() {
  const [at, setAt] = useState(0);
  const top = keywordSearch(QUESTION, 1)[0]!;
  const say = [
    <>Leo asks in <b>his</b> words. The handbook answers in <b>other</b> words.</>,
    <>Search matched <b>letters</b>. “days” also appears in “{top.heading}”, so that's what Leo got.</>,
    <>A person sees that <b>“days off” = “annual leave”</b>. To a computer they're just different letters.</>,
    <>It isn't just Leo. Two people pick the <b>same word</b> for the same thing <b>less than 20%</b> of the time.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={at === 3
      ? <><Kind k="fact" />Furnas, Landauer, Gomez &amp; Dumais, “The vocabulary problem in human-system communication”, 1987. <Kind k="illustration" />the six ways of asking.</>
      : <><Kind k="computed" />a real keyword search over Simform's handbook.</>}>
      {at < 3 && <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 18, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 6 }}><span className="tag">Leo asks</span>
          <Bubble>How many {at >= 1 ? <mark className="hl">days</mark> : 'days'} {at === 2 ? <mark className="hl">off</mark> : 'off'} do I get?</Bubble></div>
        <div style={{ display: 'grid', gap: 6 }}>
          <span className="tag">{at === 1 ? `search returns: ${top.heading}` : `handbook: ${ANSWER.heading}`}</span>
          {at === 1
            ? <Bubble><span className="muted">…Part-time contracts list their own <mark className="hl">days</mark> and hours.</span> <b>✗ wrong section</b></Bubble>
            : <Bubble>Full-time staff get 25 days of {at === 2 ? <mark className="hl">annual leave</mark> : 'annual leave'} a year. {at === 2 && <b>✓</b>}</Bubble>}
        </div>
      </div>}
      {at === 3 && <div className="rise" style={{ display: 'grid', gap: 12 }}>
        <span className="tag">the same question, six ways</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{WAYS.map(w => <Bubble key={w} dark={w === 'annual leave'}>{w}</Bubble>)}</div>
        <span className="muted" style={{ fontSize: 13 }}>Only the last one is the handbook's word. Matching letters can't connect them: they need numbers that carry <b>meaning</b>.</span>
      </div>}
    </Walk>
  );
}

// ================================================================ 2 · Words → numbers: ID numbers, then one-hot
export function WordIds() {
  const [at, setAt] = useState(0);
  const pair = ['vacation', 'leave', 'parking'];
  const say = [
    <>A computer only does <b>arithmetic</b>. First try: number each word by its <b>place in a word list</b>.</>,
    <>“vacation” ({idOf('vacation')}) is <b>{idGap('vacation', 'salary')}</b> away from “salary”, and <b>{idGap('vacation', 'leave')}</b> away from “leave”. The numbers mean nothing: it's just the alphabet.</>,
    <>Second try: give each word a <b>list</b> of numbers, one column per word, with a single 1. This is called <b>one-hot</b>.</>,
    <>No two words share a column. “vacation” is exactly as unlike “leave” as it is unlike “parking”. No meaning at all.</>,
    <>And it's huge: one column for <b>every</b> word. A real AI model knows {fmt(QWEN_TOKENS)} words and word pieces, so each list would be {fmt(QWEN_TOKENS - 1)} zeros and one 1.</>,
  ];
  const W = 520, L = 30, step = (W - 2 * L) / (WORDS.length - 1), x = (w: string) => L + idOf(w) * step;
  return (
    <Walk say={say} at={at} onAt={setAt}
      kinds={<><Kind k="computed" />IDs, gaps and shared columns, by the code in lib/vectors.ts. {at === 4 && <><Kind k="fact" />Qwen3-0.6B's word list: 151,936 entries.</>}</>}>
      {at <= 1 && <svg viewBox={`0 0 ${W} 120`} style={{ maxHeight: 170 }}>
        <line x1={L} y1={60} x2={W - L} y2={60} stroke="var(--border-strong)" />
        {WORDS.map(w => {
          const on = at === 1 && ['vacation', 'salary', 'leave'].includes(w);
          return <g key={w} opacity={at === 1 && !on ? 0.3 : 1} style={{ transition: 'opacity .3s' }}>
            <circle cx={x(w)} cy={60} r={on ? 6 : 4.5} fill="var(--foreground)" />
            <text x={x(w)} y={44} fontSize={13} textAnchor="middle" className="mono" fill="var(--foreground)">{idOf(w)}</text>
            <text x={x(w)} y={84} fontSize={12.5} textAnchor="middle" fontWeight={on ? 700 : 400} fill="var(--foreground)">{w}</text>
          </g>;
        })}
        {at === 1 && <g className="rise">
          {[['salary', -1], ['leave', 1]].map(([w, side]) => {
            const y = 60 + Number(side) * 46, x1 = x(w as string), x2 = x('vacation');
            return <g key={w}>
              <path d={`M${x1} ${60 + Number(side) * 10} Q ${(x1 + x2) / 2} ${y} ${x2} ${60 + Number(side) * 10}`} fill="none" stroke="var(--foreground)" strokeDasharray="4 3" />
              <text x={(x1 + x2) / 2} y={y + (Number(side) > 0 ? 2 : 10)} fontSize={12} textAnchor="middle" className="mono" fill="var(--foreground)">{idGap('vacation', w as string)} apart</text>
            </g>;
          })}
        </g>}
      </svg>}
      {at >= 2 && at <= 3 && <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 18, alignItems: 'center' }}>
        <table className="mono" style={{ borderCollapse: 'collapse', fontSize: 12 }}>
          <thead><tr><td />{WORDS.map(w => <td key={w} className="muted" style={{ padding: '0 4px', textAlign: 'center' }}>{w.slice(0, 4)}</td>)}</tr></thead>
          <tbody>{WORDS.map(w => {
            const on = at === 3 && pair.includes(w);
            return <tr key={w} style={{ opacity: at === 3 && !on ? 0.3 : 1, transition: 'opacity .3s' }}>
              <td style={{ paddingRight: 8, fontWeight: on ? 700 : 400 }}>{w}</td>
              {oneHot(w).map((v, i) => <td key={i} style={{ width: 30, height: 22, textAlign: 'center', border: '1px solid var(--border)', ...(v ? { background: 'var(--foreground)', color: 'var(--background)' } : { color: 'var(--muted-foreground)' }) }}>{v}</td>)}
            </tr>;
          })}</tbody>
        </table>
        {at === 3 && <div className="rise" style={{ display: 'grid', gap: 6, fontSize: 13 }}>
          <span className="tag">columns in common</span>
          {pair.slice(1).map(w => <div key={w}><b>vacation</b> &amp; <b>{w}</b>: <span className="mono">{shared(oneHot('vacation'), oneHot(w))}</span></div>)}
          <span className="muted" style={{ fontSize: 12 }}>Every pair: 0. Equally different.</span>
        </div>}
      </div>}
      {at === 4 && <div className="rise" style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span className="tag" style={{ minWidth: 70 }}>vacation</span>
          <span className="mono" style={{ fontSize: 13 }}>[0, 0, 0, 0, 0, 0, … <b>1</b> … 0, 0, 0, 0]</span><span className="muted mono" style={{ fontSize: 12 }}>{fmt(QWEN_TOKENS)} numbers</span></div>
        <span style={{ fontSize: 13.5 }}>What we want instead: a <b>short</b> list of numbers per word, where words that <b>mean</b> the same get numbers that are <b>close</b>. That list is a <b>vector</b>.</span>
      </div>}
    </Walk>
  );
}

// ================================================================ 3 · What a vector is: a list, an arrow, a colour, bytes
const G = 34, GX = 150, GY = 170; // grid: pixels per step, where [0, 0] is
const gp = (v: number[]) => [GX + v[0]! * G, GY - v[1]! * G] as const;
const nearestColour = (c: number[]) => COLOURS.map(([n, rgb]) => ({ n, rgb, d: rgb.reduce((s, x, i) => s + Math.abs(x - c[i]!), 0) })).sort((a, b) => a.d - b.d);

export function VectorBasics() {
  const [at, setAt] = useState(0);
  const [v, setV] = useState([3, 2]);
  const [rgb, setRgb] = useState([255, 150, 10]);
  const dragging = useRef(false), svg = useRef<SVGSVGElement>(null);
  const move = (e: React.PointerEvent) => {
    const m = svg.current?.getScreenCTM(); if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const n = [Math.max(-4, Math.min(5, Math.round((p.x - GX) / G))), Math.max(-3, Math.min(4, Math.round((GY - p.y) / G)))];
    if (n[0] || n[1]) setV(n);
  };
  const u = toLength1(v), deg = direction(v);
  const say = [
    <>A <b>vector</b> is an <b>ordered list of numbers</b>. [{v.join(', ')}] reads like directions: {v[0]} steps right, {v[1]} steps up. That makes an <b>arrow</b>. Drag its tip.</>,
    <>Order matters: [{v[1]}, {v[0]}] is a different arrow. The <b>dimension</b> is how many numbers there are: here, 2.</>,
    <>Every arrow has a <b>length</b> and a <b>direction</b>. Shrink or stretch it to length 1 and the direction stays the same. Then only the direction is left to compare.</>,
    <>More numbers work the same way. A <b>colour</b> is a vector of 3: [red, green, blue]. Close numbers, similar colours. Move the sliders.</>,
    <>In a computer each number takes <b>{BYTES_PER_NUMBER} bytes</b>. A real vector has hundreds or thousands of numbers, too many to draw, but the maths is the same.</>,
  ];
  const tip = gp(v), swapped = gp([v[1]!, v[0]!]);
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at === 3 ? <>{['red', 'green', 'blue'].map((c, i) => <Range key={c} label={c} value={rgb[i]!} min={0} max={255} onChange={x => setRgb(rgb.map((y, j) => (j === i ? x : y)))} />)}</> : undefined}
      kinds={at <= 2 ? <><Kind k="computed" />lengths and directions, as you drag.</>
        : at === 3 ? <><Kind k="illustration" />the three named colours. <Kind k="computed" />the differences.</>
        : <><Kind k="computed" />how 0.1 is stored, in your browser. <Kind k="fact" />vector sizes, from each model's published card.</>}>
      {at <= 2 && <div style={{ display: 'grid', gridTemplateColumns: '1fr 220px', gap: 12, alignItems: 'center' }}>
        <svg ref={svg} viewBox="0 20 340 300" style={{ touchAction: 'none', userSelect: 'none', maxHeight: 300 }}
          onPointerDown={e => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); move(e); }}
          onPointerMove={e => dragging.current && move(e)} onPointerUp={() => { dragging.current = false; }}>
          {Array.from({ length: 10 }, (_, i) => i - 4).map(i => <line key={`x${i}`} x1={GX + i * G} y1={GY - 4 * G} x2={GX + i * G} y2={GY + 3 * G} stroke="var(--border)" />)}
          {Array.from({ length: 8 }, (_, i) => i - 3).map(i => <line key={`y${i}`} x1={GX - 4 * G} y1={GY - i * G} x2={GX + 5 * G} y2={GY - i * G} stroke="var(--border)" />)}
          <line x1={GX - 4 * G} y1={GY} x2={GX + 5 * G} y2={GY} stroke="var(--border-strong)" />
          <line x1={GX} y1={GY - 4 * G} x2={GX} y2={GY + 3 * G} stroke="var(--border-strong)" />
          {at === 0 && <g>
            <line x1={GX} y1={GY} x2={tip[0]} y2={GY} stroke="var(--foreground)" strokeDasharray="3 3" />
            <line x1={tip[0]} y1={GY} x2={tip[0]} y2={tip[1]} stroke="var(--foreground)" strokeDasharray="3 3" />
            <text x={(GX + tip[0]) / 2} y={GY + (v[1]! >= 0 ? 16 : -6)} fontSize={12} textAnchor="middle" className="mono" fill="var(--foreground)">{v[0]}</text>
            <text x={tip[0] + 6} y={(GY + tip[1]) / 2 + 4} fontSize={12} className="mono" fill="var(--foreground)">{v[1]}</text>
          </g>}
          {at === 1 && <Arrow x0={GX} y0={GY} x={swapped[0]} y={swapped[1]} dashed label={`[${v[1]}, ${v[0]}]`} />}
          {at === 2 && <g>
            <circle cx={GX} cy={GY} r={G} fill="none" stroke="var(--border-strong)" strokeDasharray="3 3" />
            <path d={`M${GX + 22} ${GY} A 22 22 0 ${deg > 180 ? 1 : 0} 0 ${GX + 22 * Math.cos(rad(deg))} ${GY - 22 * Math.sin(rad(deg))}`} fill="none" stroke="var(--foreground)" strokeWidth={1.5} />
            <Arrow x0={GX} y0={GY} x={gp(u)[0]} y={gp(u)[1]} w={2.6} />
          </g>}
          <Arrow x0={GX} y0={GY} x={tip[0]} y={tip[1]} w={at === 2 ? 1.4 : 2.6} label={at === 1 ? `[${v.join(', ')}]` : undefined} />
          <circle cx={tip[0]} cy={tip[1]} r={9} fill="transparent" className="drag" />
        </svg>
        <div className="card" style={{ display: 'grid', gap: 6, fontSize: 13 }}>
          <div className="mono" style={{ fontSize: 16 }}>[{v.join(', ')}]</div>
          <div><span className="muted">dimension</span> <b className="mono">{v.length}</b></div>
          {at === 1 && <div><span className="muted">swapped</span> <b className="mono">[{v[1]}, {v[0]}]</b> <span className="muted">≠</span></div>}
          {at === 2 && <>
            <div><span className="muted">length</span> <b className="mono">√({v[0]}² + {v[1]}²) = {f2(norm(v))}</b></div>
            <div><span className="muted">direction</span> <b className="mono">{Math.round(deg)}°</b></div>
            <div><span className="muted">length 1</span> <b className="mono">[{f2(u[0]!)}, {f2(u[1]!)}]</b></div>
            <span className="muted" style={{ fontSize: 12 }}>The thick arrow: same direction, length 1 (the dashed circle).</span>
          </>}
        </div>
      </div>}
      {at === 3 && <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 22, alignItems: 'center' }}>
        <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
          <div style={{ width: 110, height: 110, borderRadius: 10, border: '1px solid var(--border)', background: `rgb(${rgb.join(',')})` }} />
          <span className="mono" style={{ fontSize: 14 }}>[{rgb.join(', ')}]</span>
        </div>
        <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
          <span className="tag">how far from each colour (differences added up)</span>
          {nearestColour(rgb).map(({ n, rgb: c, d }) => <div key={n} style={{ display: 'grid', gridTemplateColumns: '18px 60px 120px 1fr 40px', gap: 8, alignItems: 'center' }}>
            <i style={{ width: 16, height: 16, borderRadius: 4, border: '1px solid var(--border)', background: `rgb(${c.join(',')})` }} /><b>{n}</b>
            <span className="mono muted">[{c.join(', ')}]</span><Bar value={1 - d / 765} /><span className="mono muted">{d}</span></div>)}
          <span className="muted" style={{ fontSize: 12 }}>Smaller differences, closer colours. Words will work the same way.</span>
        </div>
      </div>}
      {at === 4 && <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="tag">0.1, stored in 4 bytes</span><span className="mono">{stored(0.1)}</span><span className="muted" style={{ fontSize: 12 }}>very nearly 0.1: close enough for meaning</span>
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          {SIZES.map((s, i) => <div key={s.who} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, 210px) 1fr auto', gap: 10, alignItems: 'center', fontSize: 13 }}>
            <b>{s.who}</b><Strip seed={i + 5} n={Math.round(8 + 22 * Math.log10(s.numbers) / Math.log10(2560))} />
            <span className="mono" style={{ whiteSpace: 'nowrap' }}>{fmt(s.numbers)} × {BYTES_PER_NUMBER} = {fmt(s.numbers * BYTES_PER_NUMBER)} bytes</span>
          </div>)}
        </div>
      </div>}
    </Walk>
  );
}

// ================================================================ 4 · Words as vectors: scored by hand, then learned from text
const BLANK = ['leave', 'vacation', 'holiday', 'salary', 'Paris'];

export function WordScores() {
  const [at, setAt] = useState(0);
  const rows = SCORED.map(([w, v]) => ({ w: w.trim(), v }));
  const show = at === 0 ? ['leave', 'vacation', 'salary', 'Paris'] : rows.map(r => r.w);
  const say = [
    <>Idea: score each word from 0 to 1 on a few <b>scales</b>, by hand. A word's row of scores is its <b>vector</b>.</>,
    <>“vacation” and “leave” get <b>almost the same</b> numbers, with no letters in common. “salary” and “Paris” point elsewhere.</>,
    <>People tried this in the 1950s: they rated words on scales like <b>good–bad</b>, <b>strong–weak</b> and <b>active–passive</b>.</>,
    <>But by hand, for every word? A real model knows {fmt(QWEN_TOKENS)} words and word pieces, × {fmt(QWEN_NUMBERS)} numbers each = <b>{fmt(QWEN_TOKENS * QWEN_NUMBERS)}</b> scores. Nobody can fill that in.</>,
    <>The trick: words used in the <b>same places</b> mean similar things. Which words fit the blank?</>,
    <>So training reads billions of words and <b>nudges the numbers</b> until words that share neighbours point the same way. The columns no longer have names.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      kinds={at <= 1 ? <><Kind k="illustration" />scores picked by hand.</>
        : at === 2 ? <><Kind k="fact" />Osgood, Suci &amp; Tannenbaum, “The Measurement of Meaning”, 1957.</>
        : at === 3 ? <><Kind k="fact" />Qwen3-0.6B's config. <Kind k="computed" />the product.</>
        : at === 4 ? <><Kind k="illustration" />the sentence. <Kind k="fact" />the idea is Harris (1954) and Firth (1957).</>
        : <><Kind k="fact" />word2vec, Mikolov et al. 2013: 300 numbers for 3 million words and phrases, learned from about 100 billion words of Google News.</>}>
      {at <= 1 && <table className="mono" style={{ borderCollapse: 'collapse', fontSize: 12.5 }}>
        <thead><tr><td />{SCALES.map(s => <td key={s} className="muted" style={{ padding: '0 8px 6px', textAlign: 'center' }}>{s}</td>)}</tr></thead>
        <tbody>{rows.filter(r => show.includes(r.w)).map(r => {
          const on = at === 1 && (r.w === 'vacation' || r.w === 'leave');
          return <tr key={r.w} className="rise" style={{ opacity: at === 1 && !on && !['salary', 'Paris'].includes(r.w) ? 0.3 : 1 }}>
            <td style={{ paddingRight: 12, fontWeight: on ? 700 : 400 }}>{r.w}</td>
            {r.v.map((x, i) => <td key={i} style={{ padding: 2 }}><div style={{ width: 92, height: 24, borderRadius: 4, display: 'grid', placeItems: 'center', background: `color-mix(in oklch, var(--foreground) ${Math.round(x * 85)}%, transparent)`, color: x > 0.5 ? 'var(--background)' : 'var(--foreground)' }}>{f2(x)}</div></td>)}
          </tr>;
        })}</tbody>
      </table>}
      {at === 2 && <div className="rise" style={{ display: 'grid', gap: 14, maxWidth: 460 }}>
        {[['good', 'bad'], ['strong', 'weak'], ['active', 'passive']].map(([a, b]) => <div key={a} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 64px', gap: 10, alignItems: 'center', fontSize: 13 }}>
          <b style={{ textAlign: 'right' }}>{a}</b>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ width: 16, height: 16, borderRadius: 4, border: '1px solid var(--border-strong)' }} />)}</div>
          <b>{b}</b></div>)}
        <span className="muted" style={{ fontSize: 12.5 }}>Each word, rated on each scale: a few numbers per word, filled in by people. Slow, and only as good as the scales.</span>
      </div>}
      {at === 3 && <div className="rise" style={{ display: 'grid', gap: 10 }}>
        {['leave', 'vacation', 'holiday', '…'].map((w, i) => <div key={w} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="tag" style={{ minWidth: 70 }}>{w}</span>{w !== '…' && <Strip seed={i + 11} n={36} more={`${fmt(QWEN_NUMBERS)} numbers`} />}</div>)}
        <span className="muted" style={{ fontSize: 13 }}>…and {fmt(QWEN_TOKENS - 3)} more rows.</span>
      </div>}
      {at === 4 && <div className="rise" style={{ display: 'grid', gap: 14 }}>
        <Bubble>I'm taking 5 days of <b>_____</b> in August.</Bubble>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {BLANK.map(w => <span key={w} className={`tok ${['leave', 'vacation', 'holiday'].includes(w) ? 'on' : ''}`} style={{ fontSize: 13 }}>{w} {['leave', 'vacation', 'holiday'].includes(w) ? '✓' : '✗'}</span>)}
        </div>
        <span className="muted" style={{ fontSize: 13 }}>“leave”, “vacation” and “holiday” keep the same company in millions of sentences. That alone is enough to give them similar numbers.</span>
      </div>}
      {at === 5 && <div className="rise" style={{ display: 'grid', gap: 10 }}>
        {[['vacation', 1], ['leave', 2], ['salary', 9]].map(([w, s]) => <div key={w} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="tag" style={{ minWidth: 70 }}>{w}</span><Strip seed={Number(s)} n={36} more="300 numbers, no names" /></div>)}
        <span className="muted" style={{ fontSize: 13 }}>Today's AI models do the same with 1,024 or more numbers per word. Chapter 2 opens one.</span>
      </div>}
    </Walk>
  );
}

// ================================================================ 5 · How close? The angle between two arrows
/** ILLUSTRATION: made-up vectors of 2 numbers, so they can be drawn on a page. Qwen3-0.6B's have 1,024 numbers. */
const ARROWS: [string, number, number][] = [ // word, direction (degrees), length
  ['leave', 14, 1], ['vacation', 21, 0.62], ['holiday', 29, 0.82], ['days', 60, 0.9], ['weeks', 69, 0.7],
  ['salary', 110, 0.9], ['pay', 121, 0.68], ['parking', 160, 0.6], ['Paris', 196, 0.95], ['France', 207, 0.75],
];
const V2 = ARROWS.map(([w, a, l]) => ({ w, v: [l * Math.cos(rad(a)), l * Math.sin(rad(a))] }));
const S = 180, OX = 300, OY = 225;
const P = (v: number[], k = 1) => [OX + v[0]! * S * k, OY - v[1]! * S * k] as const;

function WordArrow({ v, label, strong, faint, dashed }: { v: number[]; label?: string; strong?: boolean; faint?: boolean; dashed?: boolean }) {
  const [x, y] = P(v);
  return <Arrow x0={OX} y0={OY} x={x} y={y} w={strong ? 2.6 : 1.4} faint={faint} dashed={dashed} label={label} />;
}
/** The arc from direction a1 to a2 (degrees, counter-clockwise), at radius r pixels. */
const Arc = ({ a1, a2, r, text }: { a1: number; a2: number; r: number; text: string }) => {
  const p = (d: number) => [OX + r * Math.cos(rad(d)), OY - r * Math.sin(rad(d))];
  const [x1, y1] = p(a1), [x2, y2] = p(a2);
  return <g><path d={`M${x1} ${y1} A ${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 0 ${x2} ${y2}`} fill="none" stroke="var(--foreground)" strokeWidth={1.5} />
    <text x={OX + (r + 16) * Math.cos(rad((a1 + a2) / 2))} y={OY - (r + 16) * Math.sin(rad((a1 + a2) / 2)) + 4} fontSize={12} textAnchor="middle" fill="var(--foreground)" className="mono">{text}</text></g>;
};

export function VectorSpace() {
  const [at, setAt] = useState(0);
  const [mine, setMine] = useState<number[]>([-0.2, 0.85]);
  const dragging = useRef(false), svg = useRef<SVGSVGElement>(null);
  const point = (e: React.PointerEvent) => {
    const m = svg.current!.getScreenCTM(); if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const v = [(p.x - OX) / S, (OY - p.y) / S];
    if (norm(v) > 0.08) setMine(v);
  };
  const leave = V2[0]!.v, pairs = [V2[1]!, V2[5]!, V2[8]!];
  const near = V2.map(x => ({ ...x, c: cosine(mine, x.v) })).sort((a, b) => b.c - a.c);
  const say = [
    <>Picture word vectors as <b>arrows</b>. Here each has 2 numbers so it fits on a page: “leave” = [{f2(leave[0]!)}, {f2(leave[1]!)}].</>,
    <>Words used alike point the <b>same way</b>: time off, amounts, money and places each get a direction.</>,
    <><b>Similarity is the angle</b> between two arrows. Its score is called <b>cosine similarity</b>: same direction 1, right angle 0, opposite −1. Length doesn't count.</>,
    <><b>Drag</b> anywhere to point your own arrow. Real vectors have 1,024 numbers: the same maths, in far more directions than a page can show.</>,
  ];
  const all = at >= 1;
  return (
    <Walk say={say} at={at} onAt={setAt}
      kinds={<><Kind k="illustration" />made-up 2-number vectors, so they can be drawn. <Kind k="computed" />angles and cosines. <Kind k="fact" />1,024 numbers per vector in Qwen3-0.6B.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 200px', gap: 12, alignItems: 'center' }}>
        <svg ref={svg} viewBox="60 55 500 270" style={{ touchAction: 'none', userSelect: 'none', cursor: at === 3 ? 'crosshair' : 'default' }}
          onPointerDown={e => { if (at !== 3) return; dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); point(e); }}
          onPointerMove={e => dragging.current && point(e)} onPointerUp={() => { dragging.current = false; }}>
          <line x1={70} y1={OY} x2={555} y2={OY} stroke="var(--border-strong)" />
          <line x1={OX} y1={62} x2={OX} y2={318} stroke="var(--border-strong)" />
          <text x={555} y={OY + 16} fontSize={11} textAnchor="end" fill="var(--muted-foreground)">number 1</text>
          <text x={OX + 6} y={70} fontSize={11} fill="var(--muted-foreground)">number 2</text>
          {V2.map((x, i) => (all || i === 0) && <WordArrow key={x.w} v={x.v} label={x.w} strong={i === 0 || (at === 2 && pairs.includes(x))} faint={at === 3 || (at === 2 && i !== 0 && !pairs.includes(x))} />)}
          {at === 2 && <Arc a1={ARROWS[0]![1]} a2={ARROWS[1]![1]} r={46} text="" />}
          {at === 3 && <WordArrow v={mine} label="yours" strong dashed />}
          {at === 3 && <Arc a1={0} a2={direction(mine)} r={34} text={`${Math.round(direction(mine))}°`} />}
        </svg>
        <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
          {at === 0 && <div className="card"><span className="tag">“leave”</span><div className="mono" style={{ fontSize: 15, marginTop: 4 }}>[{f2(leave[0]!)}, {f2(leave[1]!)}]</div><div className="muted" style={{ fontSize: 12 }}>2 numbers here; 1,024 in Qwen3-0.6B</div></div>}
          {at === 1 && <div className="muted" style={{ fontSize: 12.5 }}>Close in direction = close in meaning. “Paris” points almost the opposite way to “leave”.</div>}
          {at === 2 && <div style={{ display: 'grid', gap: 8 }}>
            <span className="tag">angle to “leave” → cosine</span>
            {pairs.map(x => { const c = cosine(leave, x.v); return <div key={x.w} style={{ display: 'grid', gridTemplateColumns: '62px 38px 1fr', gap: 6, alignItems: 'center' }}>
              <b>{x.w}</b><span className="mono muted">{Math.round(Math.abs(direction(x.v) - ARROWS[0]![1]))}°</span><span className="mono">{c >= 0 ? ' ' : ''}{f2(c)}</span></div>; })}
            <span className="muted" style={{ fontSize: 12 }}>“vacation” is shorter than “leave”, and still 0.99: only direction counts.</span>
          </div>}
          {at === 3 && <div style={{ display: 'grid', gap: 6 }}>
            <div className="mono">[{f2(mine[0]!)}, {f2(mine[1]!)}] · {Math.round(direction(mine))}°</div>
            <span className="tag">closest by angle</span>
            {near.slice(0, 4).map(x => <div key={x.w} style={{ display: 'grid', gridTemplateColumns: '62px 1fr 40px', gap: 6, alignItems: 'center' }}><b>{x.w}</b><Bar value={Math.max(0, x.c)} /><span className="mono muted">{f2(x.c)}</span></div>)}
          </div>}
        </div>
      </div>
    </Walk>
  );
}
