// The big picture of each chapter: the whole system as boxes and arrows. Click a box to learn what it is, why it's
// there and what it costs; or pick a scenario and press Play to watch one request (or one file) move through it,
// with a note at every hop. One renderer, one dataset per chapter (app/web/viz/arch-data.ts).
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ARCH, type Arch, type ArchNode, type RowState, type Rows } from './arch-data.ts';
import { Figure, Seg } from './kit.tsx';

const W = 150, H = 50; // default box size, in viewBox units

/** Where the line from a's centre towards b leaves a's box. */
function edgePoint(a: ArchNode, b: ArchNode) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const hw = (a.w ?? W) / 2 + 3, hh = H / 2 + 3;
  const s = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh, 1e-6);
  return [a.x + dx * s, a.y + dy * s] as const;
}

const SAYS: Record<RowState, string> = {
  live: 'searchable',
  adding: 'written, invisible until commit',
  removing: 'deleted, still searchable until commit',
  old: 'superseded: kept, not searched',
  gone: 'gone',
};
const LOOK: Record<RowState, React.CSSProperties> = {
  live: { borderColor: 'var(--foreground)' },
  adding: { borderStyle: 'dashed', color: 'var(--muted-foreground)' },
  removing: { borderColor: 'var(--foreground)', textDecoration: 'line-through' },
  old: { color: 'var(--muted-foreground)' },
  gone: { opacity: 0.3, textDecoration: 'line-through' },
};
const pill = (state: RowState): React.CSSProperties => ({
  border: '1px solid var(--border-strong)', borderRadius: 6, padding: '1px 6px', fontSize: 11, whiteSpace: 'nowrap', ...LOOK[state],
});

/** The rows behind one step: each file row with its pieces (text + vector), and what search can see right now. */
function RowsView({ rows }: { rows: Rows }) {
  const seen = rows.flatMap(r => r.items.filter(i => i.state === 'live' || i.state === 'removing').map(i => `${i.label}${r.store !== 'Postgres' || rows.length > 1 ? ` (${r.store})` : ''}`));
  return (
    <div style={{ display: 'grid', gap: 8, marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--border-strong)' }}>
      {rows.map(r => (
        <div key={r.store} style={{ display: 'grid', gap: 4 }}>
          <span className="muted" style={{ fontSize: 11 }}>{r.store === 'Postgres' ? 'Postgres: file row · its pieces (text + vector)' : `${r.store}: copies of the vectors`}</span>
          {r.items.map(i => (
            <div key={i.label} className="rise" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
              <span className="mono" style={pill(i.state)}>{i.label}</span>
              {Array.from({ length: i.pieces ?? 0 }, (_, n) => <span key={n} className="mono" style={pill(i.piecesState ?? i.state)}>#{n + 1}</span>)}
              <span className="muted" style={{ fontSize: 11, marginLeft: 6 }}>{i.note ?? SAYS[i.state]}</span>
            </div>
          ))}
        </div>
      ))}
      <span style={{ fontSize: 12 }}><span className="muted">Search finds: </span>{seen.length ? seen.join(', ') : 'nothing'}</span>
    </div>
  );
}

export function ArchDiagram({ arg = 'basic' }: { arg?: string }) {
  const arch: Arch | undefined = ARCH[arg];
  const [scenario, setScenario] = useState(0);
  const [at, setAt] = useState(-1);        // which hop of the scenario is shown; -1 = not started
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const node = useMemo(() => new Map(arch?.nodes.map(n => [n.id, n])), [arch]);
  const steps = arch?.scenarios[scenario]?.steps ?? [];

  useEffect(() => {
    if (!playing) return;
    if (at >= steps.length - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setAt(a => a + 1), at < 0 ? 200 : 2600);
    return () => clearTimeout(t);
  }, [playing, at, steps.length]);

  if (!arch) return <div className="figure"><div className="stage muted">No diagram called “{arg}”.</div></div>;
  const pick = (i: number) => { setScenario(i); setAt(-1); setPlaying(false); setPicked(null); };
  const go = (i: number) => { setPlaying(false); setPicked(null); setAt(Math.max(-1, Math.min(steps.length - 1, i))); };

  const shown = steps.slice(0, at + 1);
  const visited = new Set(shown.map(s => s[0]));
  const current = at >= 0 ? steps[at]![0] : null;
  const prev = at > 0 ? steps[at - 1]![0] : null;
  const travelled = new Set<string>();
  for (let i = 1; i < shown.length; i++) travelled.add([shown[i - 1]![0], shown[i]![0]].sort().join('|'));
  const live = at >= 0;
  const info = picked ? node.get(picked) : null;
  const H_VIEW = Math.max(...arch.nodes.map(n => n.y)) + H / 2 + 24;

  return (
    <Figure
      controls={<>
        <Seg value={String(scenario)} options={arch.scenarios.map((s, i) => [String(i), s.name])} onChange={v => pick(Number(v))} />
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}>
          <button className="btn ghost sm" onClick={() => go(at - 1)} disabled={at < 0} title="Back one hop"><ChevronLeft /></button>
          <button className="btn default sm" onClick={() => { if (at >= steps.length - 1) setAt(-1); setPicked(null); setPlaying(p => !p); }}>
            {playing ? <><Pause />Pause</> : at >= steps.length - 1 ? <><RotateCcw />Again</> : <><Play />{at < 0 ? 'Play' : 'Continue'}</>}
          </button>
          <button className="btn ghost sm" onClick={() => go(at + 1)} disabled={at >= steps.length - 1} title="Next hop"><ChevronRight /></button>
          <span className="mono muted" style={{ fontSize: 11.5, minWidth: 40 }}>{at + 1}/{steps.length}</span>
        </div>
      </>}
      caption={<>{arch.caption} <b>Click a box</b>, or press <b>Play</b>.</>}>
      <svg viewBox={`0 0 980 ${H_VIEW}`} style={{ fontFamily: 'inherit' }}>
        <defs>
          <marker id={`arrow-${arg}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1L9 5L0 9z" fill="var(--muted-foreground)" />
          </marker>
          <marker id={`arrow-on-${arg}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1L9 5L0 9z" fill="var(--foreground)" />
          </marker>
        </defs>
        {arch.groups?.map(g => (
          <g key={g.label}>
            <rect x={g.x} y={g.y} width={g.w} height={g.h} rx={12} fill="none" stroke="var(--border-strong)" strokeDasharray="4 4" />
            <text x={g.x + 12} y={g.y + 15} fontSize={10.5} fill="var(--muted-foreground)">{g.label}</text>
          </g>
        ))}
        {arch.edges.map(([from, to, label, style], i) => {
          const a = node.get(from)!, b = node.get(to)!;
          const [x1, y1] = edgePoint(a, b), [x2, y2] = edgePoint(b, a);
          const on = travelled.has([from, to].sort().join('|'));
          const dim = live && !on;
          return (
            <g key={i} opacity={dim ? 0.35 : 1}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? 'var(--foreground)' : 'var(--muted-foreground)'} strokeWidth={on ? 1.8 : 1}
                strokeDasharray={style === 'dashed' ? '4 3' : undefined} markerEnd={`url(#arrow${on ? '-on' : ''}-${arg})`} markerStart={style === 'both' ? `url(#arrow${on ? '-on' : ''}-${arg})` : undefined} />
              {label && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 4} fontSize={9.5} textAnchor="middle" fill="var(--muted-foreground)"
                style={{ paintOrder: 'stroke', stroke: 'var(--tint-solid, var(--background))', strokeWidth: 4 }}>{label}</text>}
            </g>
          );
        })}
        {/* The request travelling along the hop being shown. */}
        {prev && current && prev !== current && (() => {
          const a = node.get(prev)!, b = node.get(current)!;
          return <circle key={`dot-${at}`} r={5} fill="var(--foreground)">
            <animateMotion dur="0.7s" fill="freeze" path={`M${a.x},${a.y} L${b.x},${b.y}`} />
            <animate attributeName="opacity" values="1;1;0" dur="0.9s" fill="freeze" />
          </circle>;
        })()}
        {arch.nodes.map(n => {
          const w = n.w ?? W, isNow = n.id === current, seen = visited.has(n.id), isPicked = n.id === picked;
          const dim = live && !seen;
          return (
            <g key={n.id} onClick={() => { setPlaying(false); setPicked(isPicked ? null : n.id); }} style={{ cursor: 'pointer' }} opacity={dim ? 0.4 : 1}>
              <rect x={n.x - w / 2} y={n.y - H / 2} width={w} height={H} rx={n.kind === 'person' ? H / 2 : 8}
                fill={isNow ? 'var(--foreground)' : 'var(--background)'}
                stroke={isNow || isPicked || seen ? 'var(--foreground)' : 'var(--border-strong)'} strokeWidth={isPicked ? 2 : seen ? 1.4 : 1}
                strokeDasharray={n.kind === 'alt' ? '4 3' : undefined} />
              {n.kind === 'store' && <line x1={n.x - w / 2 + 6} x2={n.x + w / 2 - 6} y1={n.y - H / 2 + 6} y2={n.y - H / 2 + 6} stroke={isNow ? 'var(--background)' : 'var(--border-strong)'} />}
              <text x={n.x} y={n.sub ? n.y - 3 : n.y + 4} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={isNow ? 'var(--background)' : 'var(--foreground)'}>{n.label}</text>
              {n.sub && <text x={n.x} y={n.y + 12} textAnchor="middle" fontSize={9.5} fill={isNow ? 'var(--background)' : 'var(--muted-foreground)'}>{n.sub}</text>}
            </g>
          );
        })}
      </svg>
      <div className="card" style={{ marginTop: 12, minHeight: steps.some(s => s[2]) ? 200 : 92 }}>
        {info ? <>
          <h6>{info.label}{info.sub ? <span className="muted" style={{ fontWeight: 400 }}> · {info.sub}</span> : null}</h6>
          <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr', gap: '4px 10px', fontSize: 12.5 }}>
            <span className="muted">What</span><span>{info.what}</span>
            {info.why && <><span className="muted">Why</span><span>{info.why}</span></>}
            {info.tradeoff && <><span className="muted">Catch</span><span>{info.tradeoff}</span></>}
          </div>
        </> : at >= 0 ? <>
          <h6>{at + 1}. {node.get(steps[at]![0])!.label}</h6>
          <div style={{ fontSize: 12.5 }}>{steps[at]![1]}</div>
          {steps[at]![2] && <RowsView rows={steps[at]![2]!} />}
        </> : <span className="muted" style={{ fontSize: 12.5 }}>{arch.scenarios[scenario]!.intro}</span>}
      </div>
    </Figure>
  );
}
