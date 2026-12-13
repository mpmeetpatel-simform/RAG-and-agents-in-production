// Chapter 1: vectors, through one real-world case: a shop recommending a laptop to you. You and every laptop are three
// scores (a vector). Three ways to compare them, each answering a different question:
//   dot product → scoring, cosine → comparing direction (the pattern), distance → measuring closeness.
// Then the words, and SimAI's own case, reuse the same pieces: play on the left, the three measures on the right.
// No model needed: everything runs lib/vectors.ts in the browser, the same code the step files run.
import { useState, type ReactNode } from 'react';
import {
  cosine, distance, dot, GAMER_PRO, LAPTOP_AXES, LAPTOP_SHORT, length, MEASURE_ASKS, MEASURE_NAME, MEASURES, mix, nearest, pages, PEOPLE, pick,
  QUESTION, QUIZ, rank, RIGHT, SHELF_A, SHELF_C, shelfB, SHOP, WORD_AXES, WORDS, YOU, type Item, type Measure, type Person,
} from '../../../lib/vectors.ts';
import { Kind, Seg } from './kit.tsx';

const n1 = (n: number) => String(+n.toFixed(1));
const fmt = (by: Measure, s: number, unit = '') =>
  by === 'cosine' ? s.toFixed(3) : by === 'distance' ? n1(s) + unit : Math.abs(s) >= 100 ? Math.round(s).toLocaleString('en') : String(+s.toFixed(2));
const Kinds = () => <><Kind k="illustration" />scores picked by hand. <Kind k="computed" />every comparison, arrow and ranking, live.</>;
const deg = (r: number) => (r * 180) / Math.PI;

// ---------------------------------------------------------------- shared pieces
function Slider({ label, value, min, max, step = 1, onChange, show }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; show?: (v: number) => string;
}) {
  return (
    <label style={{ display: 'grid', gap: 2, fontSize: 13 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>{label}</span><b className="mono">{show ? show(value) : value}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--foreground)' }} />
    </label>
  );
}
const Fill = ({ w, h = 6 }: { w: number; h?: number }) =>
  <div style={{ height: h, borderRadius: 99, background: 'var(--border-strong)', overflow: 'hidden' }}>
    <div style={{ width: `${Math.max(0, Math.min(1, w)) * 100}%`, height: '100%', background: 'var(--foreground)', transition: 'width .25s' }} />
  </div>;

/** Items against `ask`, best first by `by`, each with its score and a bar (or a bar of its own, via `bar`). */
function Ranked<T extends Item>({ ask, items, by, meta, bar, unit, label = 'best first', limit = 99, bare }: {
  ask: number[]; items: T[]; by: Measure | null; meta: (x: T) => ReactNode; bar?: (x: T) => ReactNode; unit?: string; label?: string; limit?: number; bare?: boolean;
}) {
  // no measure chosen yet: the items as they are, unranked
  const all = by ? rank(ask, items, by) : items.map(x => ({ ...x, score: 0 })), max = Math.max(...all.map(x => x.score)) || 1, r = all.slice(0, limit);
  return (
    <div>
      {!bare && <div className="muted" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '2px 10px', fontSize: 12, paddingBottom: 4 }}>
        <span>{label}</span><span>{by ? `${MEASURE_NAME[by]}: ${MEASURE_ASKS[by]}` : 'not ranked yet: tap a measure'}</span>
      </div>}
      {r.map((x, i) => (
        <div key={x.name} style={{ display: 'grid', gridTemplateColumns: '16px minmax(0,1fr) auto', gap: '3px 10px', alignItems: 'center', padding: '7px 0', borderTop: '1px solid var(--border)' }}>
          <span className="mono muted">{by ? i + 1 : '·'}</span>
          <span style={{ fontWeight: by && !i ? 600 : 400, minWidth: 0 }}>{x.name}<span className="muted" style={{ display: 'block', fontSize: 12, fontWeight: 400 }}>{meta(x)}</span></span>
          <span className="mono" style={{ fontWeight: 600 }}>{by ? fmt(by, x.score, unit) : ''}</span>
          {(by || bar) && <span style={{ gridColumn: '2 / 4' }}>{bar ? bar(x) : <Fill w={by === 'distance' ? 1 - x.score / (max * 1.15) : x.score / max} />}</span>}
        </div>
      ))}
    </div>
  );
}

/** What each measure would pick for `ask`, as a line per measure. */
function picksFor<T extends Item>(ask: number[], items: T[], name: (x: T) => string = x => x.name) {
  return Object.fromEntries(MEASURES.map(m => {
    const { best, tie } = pick(ask, items, m);
    return [m, tie ? `a tie: ${name(best)} = ${name(tie)}` : name(best)];
  })) as Record<Measure, string>;
}

/** The three measures as buttons (tap one to look through it), each with a line under its name. */
function MeasureButtons({ by, setBy, right, lines, hint = 'Tap a measure:' }: {
  by: Measure | null; setBy: (m: Measure) => void; right?: Measure; lines: Record<Measure, ReactNode>; hint?: string;
}) {
  return <>
    <span className="muted" style={{ fontSize: 12 }}>{hint}</span>
    {MEASURES.map(m => (
      <button key={m} onClick={() => setBy(m)} aria-pressed={m === by} style={{
        display: 'grid', gap: 2, textAlign: 'left', padding: '9px 12px', borderRadius: 8, cursor: 'pointer', font: 'inherit', color: 'inherit',
        border: `1.5px solid ${m === by ? 'var(--foreground)' : 'var(--border-strong)'}`, background: m === by ? 'var(--card)' : 'transparent',
      }}>
        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <b style={{ fontSize: 14 }}>{MEASURE_NAME[m]}</b>
          {m === right && <span style={{ fontSize: 11, fontWeight: 600, padding: '1px 8px', borderRadius: 99, background: 'var(--foreground)', color: 'var(--background)' }}>use this</span>}
        </span>
        <span className="muted">{lines[m]}</span>
      </button>
    ))}
  </>;
}

/** One real-world case, told as a puzzle. Left: the controls, then the arrows in a vector space or the ranking.
 *  Right: the three measures. Nothing is picked at first: tap a measure to see what it would pick, then show the answer. */
function Case({ controls, main, space, by, setBy, right, picks, title, why, how }: {
  controls?: ReactNode; main: ReactNode; space?: ReactNode; by: Measure | null; setBy: (m: Measure) => void; right: Measure;
  picks: Record<Measure, string>; title: string; why: ReactNode; how: ReactNode;
}) {
  const [view, setView] = useState<'space' | 'ranking'>('space');
  const [tried, setTried] = useState<Measure[]>([]), [shown, setShown] = useState(false);
  const choose = (m: Measure) => { setBy(m); if (!tried.includes(m)) setTried([...tried, m]); };
  const lines = Object.fromEntries(MEASURES.map(m => [m, tried.includes(m) ? `picks ${picks[m]}` : 'tap to try'])) as Record<Measure, string>;
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
          {controls}
          {space && <Seg value={view} options={[['space', 'Vector space'], ['ranking', 'Ranking']]} onChange={setView} />}
          {space && view === 'space' ? space : main}
        </div>
        <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
          <MeasureButtons by={by} setBy={choose} right={shown ? right : undefined} lines={lines} hint="Which measure fits? Tap each one to see what it picks:" />
          {shown
            ? <div className="verdict rise" style={{ marginTop: 6, padding: '12px 14px', borderRadius: 10, background: 'var(--foreground)', color: 'var(--background)', display: 'grid', gap: 6 }}>
              <b style={{ fontSize: 16 }}>{title}</b>
              <div>{why}</div>
              <div className="mono" style={{ fontSize: 12, padding: '6px 8px', borderRadius: 6, background: 'color-mix(in oklch, var(--background) 16%, transparent)', overflowWrap: 'anywhere' }}>{how}</div>
            </div>
            : tried.length
              ? <button className="btn default sm" onClick={() => setShown(true)} style={{ justifySelf: 'start', marginTop: 6 }}>Show the answer</button>
              : <span className="muted" style={{ fontSize: 12, marginTop: 6 }}>Try a measure, then the answer appears here.</span>}
        </div>
      </div>
      <div className="cap"><Kinds /></div>
    </div>
  );
}

/** A square plot from 0 to `max`: x across, y up, in a 100×100 viewBox. */
const P = (v: number[], max = 10) => [8 + (v[0]! / max) * 88, 92 - (v[1]! / max) * 86] as const;
const Grid = ({ x, y, max = 10 }: { x: string; y: string; max?: number }) => {
  const [ox, oy] = P([0, 0], max), [ex] = P([max, 0], max), [, ey] = P([0, max], max);
  return <g>
    {Array.from({ length: 11 }, (_, k) => { const t = (k / 10) * max, [gx] = P([t, 0], max), [, gy] = P([0, t], max);
      return <g key={k}><line x1={gx} y1={ey} x2={gx} y2={oy} stroke="var(--border)" strokeWidth={0.3} /><line x1={ox} y1={gy} x2={ex} y2={gy} stroke="var(--border)" strokeWidth={0.3} /></g>; })}
    <line x1={ox} y1={oy} x2={ex} y2={oy} stroke="var(--border-strong)" strokeWidth={0.5} />
    <line x1={ox} y1={oy} x2={ox} y2={ey} stroke="var(--border-strong)" strokeWidth={0.5} />
    <text x={ex} y={oy + 6} fontSize={3.4} textAnchor="end" fill="var(--muted-foreground)">{x} →</text>
    <text x={ox + 1.5} y={ey - 2} fontSize={3.4} fill="var(--muted-foreground)">↑ {y}</text>
  </g>;
};

// ---------------------------------------------------------------- the vector space: arrows, and what each measure looks at
/** A thin outline in the page colour around text drawn over lines, so it stays readable. */
const HALO = { stroke: 'var(--background)', strokeWidth: 0.9, paintOrder: 'stroke' } as const;

/** An arrow from (x0, y0) to (x, y), in viewBox units. Too short to draw: a dot. */
function Arrow({ x0, y0, x, y, w = 0.8, color = 'var(--foreground)', opacity = 1 }: { x0: number; y0: number; x: number; y: number; w?: number; color?: string; opacity?: number }) {
  const L = Math.hypot(x - x0, y - y0);
  if (L < 1.2) return <circle cx={x} cy={y} r={0.9} fill={color} opacity={opacity} />;
  const dx = (x - x0) / L, dy = (y - y0) / L, h = Math.min(3.2, L * 0.45), s = h * 0.5;
  return <g opacity={opacity} style={{ transition: 'opacity .2s' }}>
    <line x1={x0} y1={y0} x2={x - dx * h * 0.7} y2={y - dy * h * 0.7} stroke={color} strokeWidth={w} strokeLinecap="round" />
    <polygon points={`${x},${y} ${x - dx * h - dy * s},${y - dy * h + dx * s} ${x - dx * h + dy * s},${y - dy * h - dx * s}`} fill={color} />
  </g>;
}

/** Labels that move up out of each other's way. Width is guessed from the number of letters. */
function placeLabels(list: { key: string; x: number; y: number; text: string }[]) {
  const placed: { x: number; y: number; w: number; end: boolean; key: string; text: string }[] = [];
  for (const l of list) {
    const w = l.text.length * 1.85 + 1, end = l.x + 2.2 + w > 99;
    const x = end ? l.x - 2.2 : l.x + 2.2, left = end ? x - w : x;
    let y = end ? l.y - 3 : l.y + 1.2; // a label left of its tip goes above it, off the arrow's line
    for (let tries = 0; tries < 12 && placed.some(q => Math.abs(q.y - y) < 4 && left < (q.end ? q.x : q.x + q.w) && (q.end ? q.x - q.w : q.x) < left + w); tries++) y -= 4.2;
    placed.push({ x, y, w, end, key: l.key, text: l.text });
  }
  return placed;
}

/** What one measure looks at, drawn between `a` (the arrow you compare against) and `b`:
 *  dot product = how far b reaches along a; cosine = the angle between them; distance = the gap between the tips. */
function Geometry({ a, b, by, max, map }: { a: number[]; b: number[]; by: Measure; max: number; map?: (v: number[]) => readonly [number, number] }) {
  const M = map ?? ((v: number[]) => P(v, max));
  const [ox, oy] = M([0, 0]), [ax, ay] = M(a), [bx, by_] = M(b);
  if (by === 'distance') {
    // the label sits beside the gap, on the upper side, so it never covers the line or the arrows
    const L = Math.hypot(bx - ax, by_ - ay) || 1;
    let nx = -(by_ - ay) / L, ny = (bx - ax) / L;
    if (ny > 0) { nx = -nx; ny = -ny; }
    const mx = (ax + bx) / 2 + nx * 4.5, my = (ay + by_) / 2 + ny * 4.5;
    return <g>
      <line x1={ax} y1={ay} x2={bx} y2={by_} stroke="var(--foreground)" strokeWidth={0.9} strokeDasharray="1.6 1.1" />
      <text x={mx} y={my + 1.2} fontSize={3.4} fontWeight={700} textAnchor="middle" fill="var(--foreground)" {...HALO}>gap {n1(distance(a, b))}</text>
    </g>;
  }
  if (by === 'cosine') {
    // the arc goes the short way round from one arrow to the other, whichever way they point
    const t1 = Math.atan2(oy - ay, ax - ox), t2 = Math.atan2(oy - by_, bx - ox);
    let d = t2 - t1; while (d > Math.PI) d -= 2 * Math.PI; while (d <= -Math.PI) d += 2 * Math.PI;
    const lo = d >= 0 ? t1 : t2, hi = lo + Math.abs(d), r = 13;
    const pt = (t: number, rr = r) => [ox + rr * Math.cos(t), oy - rr * Math.sin(t)] as const;
    const [x1, y1] = pt(lo), [x2, y2] = pt(hi), [tx, ty] = pt((lo + hi) / 2, r + 5);
    return <g>
      {hi - lo > 0.01 && <path d={`M${ox} ${oy} L${x1} ${y1} A ${r} ${r} 0 0 0 ${x2} ${y2} Z`} fill="var(--foreground)" opacity={0.14} />}
      {hi - lo > 0.01 && <path d={`M${x1} ${y1} A ${r} ${r} 0 0 0 ${x2} ${y2}`} fill="none" stroke="var(--foreground)" strokeWidth={0.8} />}
      {deg(hi - lo) >= 5 && <text x={tx} y={ty + 1.2} fontSize={3.4} fontWeight={700} textAnchor="middle" fill="var(--foreground)" {...HALO}>{Math.round(deg(hi - lo))}°</text>}
    </g>;
  }
  const t = dot(a, b) / (dot(a, a) || 1), [px, py] = M(a.map(x => x * t));
  return <g>
    <line x1={ox} y1={oy} x2={px} y2={py} stroke="var(--foreground)" strokeWidth={3} strokeLinecap="round" opacity={0.25} />
    <line x1={bx} y1={by_} x2={px} y2={py} stroke="var(--foreground)" strokeWidth={0.5} strokeDasharray="1.2 1" />
    <circle cx={px} cy={py} r={0.9} fill="var(--foreground)" />
  </g>;
}

/** Things as arrows from the corner. `ask` is the arrow everything is compared with; `best` is the measure's pick.
 *  `geometry` draws what the measure looks at; leave it off when the arrows show only 2 of many numbers. */
function Space({ ask, items, best, by, axes, max, geometry = true, mark = true, svgProps, note }: {
  ask: Item; items: Item[]; best?: string; by: Measure | null; axes: readonly [string, string]; max: number; geometry?: boolean; mark?: boolean;
  svgProps?: React.SVGProps<SVGSVGElement> & { ref?: React.Ref<SVGSVGElement> }; note?: ReactNode;
}) {
  const [ox, oy] = P([0, 0], max), b = items.find(i => i.name === best);
  const tip = (v: number[]) => P(v, max);
  const order = [ask, ...(b ? [b] : []), ...items.filter(i => i !== b)];
  const labels = placeLabels(order.map(i => { const [x, y] = tip(i.v); return { key: i.name, x, y, text: i === b && mark ? `${i.name} ✓` : i.name }; }));
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <svg viewBox="0 0 100 100" role="img" aria-label={`Arrows for ${order.map(i => i.name).join(', ')}`} style={{ maxHeight: 360, overflow: 'visible' }} {...svgProps}>
        <Grid x={axes[0]} y={axes[1]} max={max} />
        {geometry && b && by && <Geometry a={ask.v} b={b.v} by={by} max={max} />}
        {items.filter(i => i !== b).map(i => { const [x, y] = tip(i.v); return <Arrow key={i.name} x0={ox} y0={oy} x={x} y={y} w={0.6} color="var(--muted-foreground)" opacity={0.75} />; })}
        {b && (() => { const [x, y] = tip(b.v); return <Arrow x0={ox} y0={oy} x={x} y={y} w={0.9} />; })()}
        {(() => { const [x, y] = tip(ask.v); return <Arrow x0={ox} y0={oy} x={x} y={y} w={1.4} />; })()}
        {labels.map(l => {
          const strong = l.key === ask.name || l.key === best;
          return <text key={l.key} x={l.x} y={l.y} fontSize={3.4} textAnchor={l.end ? 'end' : 'start'} fontWeight={strong ? 700 : 400}
            fill={strong ? 'var(--foreground)' : 'var(--muted-foreground)'} stroke="var(--background)" strokeWidth={0.9} paintOrder="stroke">{l.text}</text>;
        })}
      </svg>
      {note && <span className="muted" style={{ fontSize: 12 }}>{note}</span>}
    </div>
  );
}
const LOOKS_AT: Record<Measure | 'none', string> = {
  none: 'Tap a measure to see what it picks.',
  dot: 'Dot product: how far the pick reaches along the bold arrow (shaded), times the bold arrow’s length.',
  cosine: 'Cosine: the angle between the arrows. 0° → 1. Length doesn’t count.',
  distance: 'Distance: the gap between the two tips.',
};

// ================================================================ The laptop shop: three shoppers, three ways to compare
const LAPTOP_KINDS = <><Kind k="illustration" />laptop scores picked by hand. <Kind k="computed" />every product, sum and gap, live.</>;
const Vec = ({ v }: { v: number[] }) => <span className="mono">[{v.map(n1).join(', ')}]</span>;
const person = (id: Person['id']) => PEOPLE.find(p => p.id === id)!;
/** A measure's name inside a sentence: “the dot product”, “cosine”, “distance”. */
const the = (m: Measure) => m === 'dot' ? 'the dot product' : MEASURE_NAME[m].toLowerCase();

/** A laptop (or a wish) as three bars, one per feature, 0 to `max`. */
function Bars({ v, max = 10, tall = 54 }: { v: number[]; max?: number; tall?: number }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${v.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'end' }}>
      {v.map((x, i) => (
        <div key={i} style={{ display: 'grid', gap: 3, justifyItems: 'center' }}>
          <b className="mono" style={{ fontSize: 12 }}>{n1(x)}</b>
          <div style={{ width: '100%', height: tall, display: 'flex', alignItems: 'flex-end', borderRadius: 4, background: 'var(--border)' }}>
            <div style={{ width: '100%', height: `${Math.min(1, x / max) * 100}%`, borderRadius: 4, background: 'var(--foreground)', transition: 'height .25s' }} />
          </div>
          <span className="muted" style={{ fontSize: 11 }}>{LAPTOP_SHORT[i]}</span>
        </div>
      ))}
    </div>
  );
}

/** A person's three wishes as sliders, with a way back to the example's numbers. */
function WishSliders({ wish, setWish }: { wish: number[]; setWish: (v: number[]) => void }) {
  const changed = wish.some((x, i) => x !== YOU[i]);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {LAPTOP_AXES.map((a, i) => <Slider key={a} label={a} value={wish[i]!} min={0} max={10} onChange={x => setWish(wish.map((y, j) => j === i ? x : y))} />)}
      {changed && <button className="btn sm" onClick={() => setWish(YOU)} style={{ justifySelf: 'start', border: '1.5px solid var(--border-strong)' }}>Back to [{YOU.join(', ')}]</button>}
    </div>
  );
}

const Card = ({ children, strong }: { children: ReactNode; strong?: boolean }) =>
  <div className="rise" style={{ padding: '10px 12px', borderRadius: 10, display: 'grid', gap: 8, background: strong ? 'var(--foreground)' : 'var(--card)', color: strong ? 'var(--background)' : 'inherit', border: '1px solid var(--border)' }}>{children}</div>;

/** Who's shopping, and what they say: the top of every person's slide. */
const Shopper = ({ p, children }: { p: Person; children?: ReactNode }) =>
  <div style={{ display: 'grid', gridTemplateColumns: '44px 1fr', gap: 12, alignItems: 'center' }}>
    <span style={{ width: 44, height: 44, borderRadius: 99, display: 'grid', placeItems: 'center', background: 'var(--foreground)', color: 'var(--background)', fontWeight: 700, fontSize: 18 }}>{p.id}</span>
    <span style={{ display: 'grid' }}><b>Person {p.id} · {p.short}</b><span style={{ fontStyle: 'italic' }}>“{p.wants}”</span>{children}</span>
  </div>;

/** The answer for this person: which measure, its real-world question, and what the wrong measure would have picked. */
function Answer({ p, ask, shelf, why, wrong }: { p: Person; ask: number[]; shelf: Item[]; why: ReactNode; wrong: ReactNode }) {
  const { best, tie } = pick(ask, shelf, p.contrast);
  return <>
    <Card strong>
      <b style={{ fontSize: 16 }}>Person {p.id} needs {the(p.measure)}</b>
      <span>“{p.question}”</span>
      <span style={{ opacity: 0.85 }}>{why}</span>
    </Card>
    <Card>
      <span><span className="muted">With {the(p.contrast)} instead: </span><b>{tie ? `a tie, ${best.name} = ${tie.name}` : `${best.name} (${fmt(p.contrast, best.score)})`}</b></span>
      <span className="muted" style={{ fontSize: 13 }}>✗ {wrong}</span>
    </Card>
  </>;
}

// ---------------------------------------------------------------- 0 · The shop: every laptop is a vector, and three people walk in
export function LaptopShop() {
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 22, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 10 }}>
          <span className="muted">Every laptop gets three scores, 0 to 10: a list of numbers, a <b>vector</b>.</span>
          <span className="muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><span>laptop</span><span>[gaming, battery, light]</span></span>
          {SHOP.map(l => (
            <div key={l.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
              <b>{l.name}</b><Vec v={l.v} />
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
          <span className="muted">Three people walk in. Each wants something different:</span>
          {PEOPLE.map(p => <Card key={p.id}><Shopper p={p} /></Card>)}
          <span className="muted" style={{ fontSize: 13 }}>Same shop, same numbers. Three different questions, so three different ways to compare.</span>
        </div>
      </div>
      <div className="cap">{LAPTOP_KINDS}</div>
    </div>
  );
}

// ---------------------------------------------------------------- 1 · Person A strongly likes something → dot product
export function LaptopDot() {
  const p = person('A'), [wish, setWish] = useState(YOU);
  const r = rank(wish, SHELF_A, 'dot'), max = Math.max(...r.map(x => x.score), 1);
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 16 }}>
        <Shopper p={p} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 22, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 12 }}>
            <span><b>How much Person A cares</b> <Vec v={wish} /></span>
            <WishSliders wish={wish} setWish={setWish} />
            <Bars v={wish} />
          </div>
          <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
            <span className="muted">Multiply feature by feature, then add up. Bigger = stronger match:</span>
            {r.map((l, k) => (
              <Card key={l.name}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><b>{k + 1}. {l.name} {k === 0 ? '✓' : ''}</b><Vec v={l.v} /></span>
                <span className="mono" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{wish.map((y, i) => `${y}×${n1(l.v[i]!)}`).join(' + ')} = <b style={{ fontSize: 18 }}>{n1(l.score)}</b></span>
                <Fill w={l.score / max} h={8} />
              </Card>
            ))}
            <Answer p={p} ask={wish} shelf={SHELF_A}
              why={<>Gamer Lite has the same balance as Gamer Pro, but only half the power. Person A wants <b>more</b>, and only the dot product counts “more”.</>}
              wrong="Cosine only sees the pattern, so it can't tell the strong laptop from the weak one." />
          </div>
        </div>
      </div>
      <div className="cap">{LAPTOP_KINDS}</div>
    </div>
  );
}

// ---------------------------------------------------------------- 2 · Person B looks for something similar → cosine
/** A feature mix as one bar split into shares: what cosine looks at. */
const SHADES = ['var(--foreground)', 'color-mix(in oklch, var(--foreground) 55%, transparent)', 'color-mix(in oklch, var(--foreground) 22%, transparent)'];
const MixBar = ({ v }: { v: number[] }) =>
  <div style={{ display: 'flex', height: 22, borderRadius: 6, overflow: 'hidden', background: 'var(--border)' }}>
    {mix(v).map((x, i) => <div key={i} title={`${LAPTOP_SHORT[i]} ${x}%`} style={{ width: `${x}%`, background: SHADES[i], transition: 'width .25s', color: i ? 'var(--foreground)' : 'var(--background)', fontSize: 11, display: 'grid', placeItems: 'center', overflow: 'hidden', whiteSpace: 'nowrap' }}>{x >= 12 ? `${x}%` : ''}</div>)}
  </div>;
export function LaptopCosine() {
  const p = person('B'), [size, setSize] = useState(0.5);
  const shelf = shelfB(size), r = rank(GAMER_PRO.v, shelf, 'cosine');
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 16 }}>
        <Shopper p={p}><span className="muted" style={{ fontSize: 13 }}>Looking at: Gamer Pro <Vec v={GAMER_PRO.v} /></span></Shopper>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 22, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 12 }}>
            <span className="muted">The pattern: each feature's share of the laptop.</span>
            {[GAMER_PRO, ...shelf].map(l => <div key={l.name} style={{ display: 'grid', gridTemplateColumns: '84px 1fr', gap: 8, alignItems: 'center' }}><b style={{ fontSize: 13 }}>{l.name}</b><MixBar v={l.v} /></div>)}
            <span className="muted" style={{ fontSize: 12, display: 'flex', gap: 12, flexWrap: 'wrap' }}>{LAPTOP_SHORT.map((f, i) =>
              <span key={f} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 2, background: SHADES[i] }} />{f}</span>)}</span>
            <Slider label="Gamer Lite's size, compared with Gamer Pro" value={size} min={0.1} max={1} step={0.1} onChange={setSize} show={v => `× ${v}`} />
            <span className="muted" style={{ fontSize: 12 }}>Gamer Lite = <Vec v={shelf[0]!.v} />: smaller numbers, the same shares.</span>
          </div>
          <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
            <span className="muted">Cosine with the Gamer Pro (1 = the same pattern):</span>
            {r.map((l, k) => (
              <Card key={l.name}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><b>{k + 1}. {l.name} {k === 0 ? '✓' : ''} <Vec v={l.v} /></b><b className="mono" style={{ fontSize: 18 }}>{l.score.toFixed(3)}</b></span>
                <Fill w={l.score} h={8} />
              </Card>
            ))}
            <Answer p={p} ask={GAMER_PRO.v} shelf={shelf}
              why={<>Gamer Lite points the same way as the Gamer Pro: cosine = 1 at any size. Cosine compares the <b>pattern</b>, not how big the numbers are.</>}
              wrong="The dot product picks the biggest numbers, not the most alike. Maxed-out is a different kind of laptop." />
          </div>
        </div>
      </div>
      <div className="cap">{LAPTOP_KINDS}</div>
    </div>
  );
}

// ---------------------------------------------------------------- 3 · Person C wants exactly this → distance
export function LaptopDistance() {
  const p = person('C'), [wish, setWish] = useState(YOU);
  const r = rank(wish, SHELF_C, 'distance'), max = Math.max(...r.map(x => x.score), 1);
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 16 }}>
        <Shopper p={p} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 22, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 12 }}>
            <span><b>Person C's exact target</b> <Vec v={wish} /></span>
            <WishSliders wish={wish} setWish={setWish} />
            <Bars v={wish} />
          </div>
          <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
            <span className="muted">Gap on each feature, squared, added up, square-rooted. Smaller = closer:</span>
            {r.map((l, k) => (
              <Card key={l.name}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><b>{k + 1}. {l.name} {k === 0 ? '✓' : ''}</b><Vec v={l.v} /></span>
                <span className="mono" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>√({l.v.map((x, i) => `${n1(Math.abs(x - wish[i]!))}²`).join(' + ')}) = <b style={{ fontSize: 18 }}>{l.score.toFixed(2)}</b></span>
                <Fill w={1 - l.score / (max * 1.15)} h={8} />
              </Card>
            ))}
            <Answer p={p} ask={wish} shelf={SHELF_C}
              why={<>Person C doesn't want more or less, just <b>this</b>. Distance 0 = exactly what they asked for.</>}
              wrong="More of everything scores higher, even lightweight that Person C didn't ask for. Too much is a miss too." />
          </div>
        </div>
      </div>
      <div className="cap">{LAPTOP_KINDS}</div>
    </div>
  );
}

/** A round top for a plot: the biggest number, plus a little room. */
const roomy = (xs: number[]) => { const m = Math.max(...xs) * 1.1, k = 10 ** Math.floor(Math.log10(m)); return Math.ceil(m / k) * k; };

// ================================================================ 6 · Which one, when? The rule, then practise it
const SAYS: Record<Measure, string> = { dot: 'Scoring: the more, the better', cosine: 'Comparing direction: same pattern, any size', distance: 'Measuring closeness: nearest to the target' };
export function WhichOne() {
  const [answers, setAnswers] = useState<(Measure | null)[]>(QUIZ.map(() => null));
  const right = answers.filter((a, i) => a === QUIZ[i]!.answer).length, done = answers.filter(Boolean).length;
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 10 }}>
          {PEOPLE.map(p => (
            <div key={p.id} style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--card)', border: '1px solid var(--border)', display: 'grid', gap: 4 }}>
              <span className="muted" style={{ fontSize: 12 }}>Person {p.id} · {p.short}</span>
              <b style={{ fontSize: 16 }}>{MEASURE_NAME[p.measure]}</b>
              <span>{SAYS[p.measure]}</span><span className="muted" style={{ fontSize: 12 }}>“{p.question}”</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <b>Your turn: which one?</b>
          <span className="mono muted">{done ? `${right}/${done} right` : 'pick one per line'}</span>
        </div>
        {QUIZ.map((q, i) => {
          const a = answers[i];
          return (
            <div key={q.job} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 8, alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <span>{q.job}{a && <span className="muted" style={{ display: 'block', fontSize: 12 }}>{a === q.answer ? '✓ Right. ' : `✗ It's ${MEASURE_NAME[q.answer].toLowerCase()}. `}{q.why}</span>}</span>
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {MEASURES.map(m => {
                  const on = a === m, show = a && m === q.answer;
                  return <button key={m} className="btn sm" onClick={() => setAnswers(answers.map((x, j) => j === i ? m : x))} aria-pressed={on}
                    style={{ border: `1.5px solid ${show || on ? 'var(--foreground)' : 'var(--border-strong)'}`, background: show ? 'var(--foreground)' : 'transparent', color: show ? 'var(--background)' : 'inherit', fontWeight: show ? 600 : 400 }}>
                    {MEASURE_NAME[m]}
                  </button>;
                })}
              </span>
            </div>
          );
        })}
      </div>
      <div className="cap"><Kind k="illustration" />everyday jobs, to practise the rule.</div>
    </div>
  );
}

// ================================================================ 7 · Words as numbers
export function WordMap() {
  const [sel, setSel] = useState('vacation');
  const near = nearest(sel), v = WORDS.find(w => w.name === sel)!.v, top = near[0]!.name;
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 20, alignItems: 'start' }}>
        <Space ask={{ name: sel, v }} items={WORDS.filter(w => w.name !== sel)} best={top} by="cosine" axes={WORD_AXES} max={1}
          note="Every word is an arrow. Same mix of meaning = pointing the same way. The wedge is the angle to the closest word." />
        <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
          <span className="muted">Tap a word:</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {WORDS.map(w => <button key={w.name} className="btn sm" aria-pressed={w.name === sel} onClick={() => setSel(w.name)}
              style={{ border: `1.5px solid ${w.name === sel ? 'var(--foreground)' : 'var(--border-strong)'}`, fontWeight: w.name === sel ? 600 : 400 }}>{w.name}</button>)}
          </div>
          <span><b>{sel}</b> = <span className="mono">[{v.join(', ')}]</span> <span className="muted" style={{ fontSize: 12 }}>({WORD_AXES.join(', ')})</span></span>
          <Ranked ask={v} items={near} by="cosine" label={`Closest meaning to “${sel}”`} meta={w => `[${w.v.join(', ')}]`} />
        </div>
      </div>
      <div className="cap"><Kind k="illustration" />scores picked by hand. <Kind k="computed" />every cosine and angle, live.</div>
    </div>
  );
}

// ================================================================ 8 · SimAI: a short question against long pages → cosine
export function SimAIPick() {
  const [leave, setLeave] = useState(3), [pay, setPay] = useState(1);
  const [by, setBy] = useState<Measure | null>(null);
  const items = pages(leave, pay), q = QUESTION.v, shown = by ? pick(q, items, by).best.name : undefined;
  const lines = (n: number) => `${n} ${n === 1 ? 'line' : 'lines'}`;
  return (
    <Case by={by} setBy={setBy} right={RIGHT.simai} picks={picksFor(q, items)}
      title="Use cosine"
      why={<>Pages come in every length. A long page isn't a better answer, and a short one isn't closer. Cosine looks only at the <b>direction</b>, what it's about, so the leave page wins at any length.</>}
      how={<>{items.map(p => `${p.name}: cosine ${cosine(q, p.v).toFixed(3)}`).join(' · ')}</>}
      controls={<>
        <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--card)' }}><b>{QUESTION.name}</b> <span className="mono muted" style={{ fontSize: 12 }}>[{q.join(', ')}]</span></div>
        <Slider label="How long is the leave page?" value={leave} min={1} max={10} onChange={setLeave} show={lines} />
        <Slider label="How long is the payroll page?" value={pay} min={1} max={10} onChange={setPay} show={lines} />
      </>}
      space={<Space ask={{ name: 'Leo’s question', v: q }} items={items} best={shown} by={by} axes={WORD_AXES}
        max={roomy([...items.flatMap(p => p.v), ...q])} note={`A longer page = a longer arrow, same direction. ${LOOKS_AT[by ?? 'none']}`} />}
      main={<Ranked ask={q} items={items} by={by} label="Which page answers Leo?" meta={p => `about time off ${n1(p.v[0]!)} · about money ${n1(p.v[1]!)} · length ${n1(length(p.v))}`} />} />
  );
}