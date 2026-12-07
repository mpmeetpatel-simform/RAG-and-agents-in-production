// Phase "Scale": chapter 5 (queue + workers), 07 (stations), 08 (percentiles).
import { Pause, Play, RotateCcw, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Bar, Figure, Range, Seg, useTicker } from './kit.tsx';
import real from './real.json';

// ---------- 06 · A queue, workers, retries with backoff, a failed list ----------
type Job = { id: number; state: 'queued' | 'running' | 'waiting' | 'done' | 'failed'; progress: number; tries: number; wait: number };
const BROKEN = new Set([7, 19]); // these two files are broken: they fail every time

export function Kitchen() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [workers, setWorkers] = useState(3);
  const [limit, setLimit] = useState(false);
  const clock = useRef({ t: 0, lastStart: -1 });
  const running = jobs.some(j => j.state !== 'done' && j.state !== 'failed');
  useTicker(running, dt => {
    clock.current.t += dt;
    const now = clock.current.t;
    setJobs(prev => {
      const next = prev.map(j => ({ ...j }));
      for (const j of next) {
        if (j.state === 'waiting' && now >= j.wait) j.state = 'queued';
        if (j.state !== 'running') continue;
        j.progress += dt / 1.2;
        if (j.progress < 1) continue;
        const fails = BROKEN.has(j.id) || (j.tries === 0 && j.id % 5 === 3); // a few fail once (busy embedder), two always
        if (!fails) { j.state = 'done'; continue; }
        j.tries++; j.progress = 0;
        if (j.tries >= 3) j.state = 'failed';
        else { j.state = 'waiting'; j.wait = now + 2 ** (j.tries - 1); } // 1 s, then 2 s
      }
      let busy = next.filter(j => j.state === 'running').length;
      for (const j of next) {
        if (busy >= workers || j.state !== 'queued') continue;
        if (limit && now - clock.current.lastStart < 0.5) break; // at most 2 starts per second
        j.state = 'running'; busy++; clock.current.lastStart = now;
      }
      return next;
    });
  });
  const upload = () => {
    clock.current = { t: 0, lastStart: -1 };
    setJobs(Array.from({ length: 24 }, (_, i) => ({ id: i + 1, state: 'queued', progress: 0, tries: 0, wait: 0 })));
  };
  const by = (s: Job['state']) => jobs.filter(j => j.state === s);
  const Ticket = ({ j }: { j: Job }) => (
    <span className="tok" title={`file-${j.id}`} style={{ opacity: j.state === 'waiting' ? 0.5 : 1 }}>
      #{j.id}{j.tries ? ` ↻${j.tries}` : ''}
    </span>
  );
  return (
    <Figure
      controls={<>
        <button className="btn default sm" onClick={upload}><Upload />Upload 24 files</button>
        <Range label="Workers" value={workers} min={1} max={8} onChange={setWorkers} />
        <Seg value={limit ? 'y' : 'n'} onChange={v => setLimit(v === 'y')} options={[['n', 'No rate limit'], ['y', 'Max 2 starts/s']]} />
      </>}
      caption={<>The upload writes 24 tickets and answers at once. Workers take them one by one. A failed job is retried (↻). Files #7 and #19 are broken: after 3 tries they're set aside, and the other 22 still finish.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 0.9fr 0.8fr', gap: 10 }}>
        <div className="card"><h6>Queue (Redis) · {by('queued').length + by('waiting').length}</h6><div className="chip-list">{[...by('queued'), ...by('waiting')].map(j => <Ticket key={j.id} j={j} />)}</div></div>
        <div className="card"><h6>Workers · {workers}</h6>
          <div style={{ display: 'grid', gap: 5 }}>{Array.from({ length: workers }, (_, w) => {
            const j = by('running')[w];
            return <div key={w} style={{ display: 'grid', gridTemplateColumns: '38px 1fr', gap: 6, alignItems: 'center', fontSize: 11.5 }}><span className="mono muted">{j ? `#${j.id}` : 'idle'}</span><Bar value={j?.progress ?? 0} /></div>;
          })}</div>
        </div>
        <div className="card"><h6>Done</h6><b className="num">{by('done').length}</b></div>
        <div className="card"><h6>Failed</h6><div className="chip-list">{by('failed').map(j => <Ticket key={j.id} j={j} />)}</div></div>
      </div>
    </Figure>
  );
}

// ---------- 07 · Stations: the slowest one sets the pace ----------
export function Assembly() {
  const [parsers, setParsers] = useState(4), [embedders, setEmbedders] = useState(1), [batch, setBatch] = useState(false);
  const [run, setRun] = useState(false);
  const [s, setS] = useState({ queued: 200, parsed: 0, done: 0, t: 0 });
  const parseRate = parsers * 3, embedRate = embedders * (batch ? 2.6 : 2); // files per second
  useTicker(run, dt => setS(p => {
    if (p.done >= 200) { setRun(false); return p; }
    const parse = Math.min(p.queued, parseRate * dt), embed = Math.min(p.parsed + parse, embedRate * dt);
    return { queued: p.queued - parse, parsed: p.parsed + parse - embed, done: p.done + embed, t: p.t + dt };
  }));
  const slow = parseRate < embedRate ? 'parse' : 'embed';
  const station = (id: 'parse' | 'embed', name: string, needs: string, rate: number, workers: number) => (
    <div className={`card ${slow === id ? 'on' : ''}`}>
      <h6>{name}</h6>
      <div className="muted" style={{ fontSize: 11.5 }}>needs {needs}</div>
      <div className="mono" style={{ marginTop: 6 }}>{workers} × → <b>{rate} files/s</b></div>
      {slow === id && <div className="lbl" style={{ marginTop: 4 }}>bottleneck</div>}
    </div>
  );
  return (
    <Figure
      controls={<>
        <button className="btn default sm" onClick={() => { if (s.done >= 200) setS({ queued: 200, parsed: 0, done: 0, t: 0 }); setRun(!run); }}>{run ? <Pause /> : <Play />}{run ? 'Pause' : 'Ingest 200 files'}</button>
        <button className="btn ghost sm" onClick={() => { setRun(false); setS({ queued: 200, parsed: 0, done: 0, t: 0 }); }}><RotateCcw /></button>
        <Range label="Parse workers" value={parsers} min={1} max={8} onChange={setParsers} />
        <Range label="Embed workers" value={embedders} min={1} max={4} onChange={setEmbedders} />
        <Seg value={batch ? 'y' : 'n'} onChange={v => setBatch(v === 'y')} options={[['n', '1 chunk per call'], ['y', 'Batches of 32']]} />
      </>}
      caption={<>The line moves at its slowest station's speed: <b>{Math.min(parseRate, embedRate)} files/s</b>. More readers past that only grow the pile in front of the model.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 24px 1fr 24px 1fr 24px 1fr', gap: 6, alignItems: 'center' }}>
        <div className="card"><h6>queued</h6><b className="num">{Math.round(s.queued)}</b></div><span className="muted">→</span>
        {station('parse', 'Parse + chunk', 'CPU', parseRate, parsers)}<span className="muted">→</span>
        <div className="card"><h6>waiting to embed</h6><b className="num">{Math.round(s.parsed)}</b></div><span className="muted">→</span>
        {station('embed', 'Embed + save', 'the model', embedRate, embedders)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 10, alignItems: 'center', marginTop: 12 }}>
        <Bar value={s.done / 200} /><span className="mono">{Math.round(s.done)} done · {s.t.toFixed(1)} s</span>
      </div>
    </Figure>
  );
}

// ---------- 08 · Average, p50, p95 on real search times ----------
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!; };

export function Percentiles() {
  const [slow, setSlow] = useState(0);
  const times = useMemo(() => [...real.latencies, ...Array.from({ length: slow }, (_, i) => 1500 + i * 120)], [slow]);
  const avg = times.reduce((a, b) => a + b, 0) / times.length, p50 = pct(times, 50), p95 = pct(times, 95);
  const top = Math.max(150, Math.max(...times) * 1.05), W = 600, x = (v: number) => 20 + (v / top) * (W - 40);
  const bins = new Map<number, number>();
  for (const t of times) { const b = Math.round(x(t) / 6) * 6; bins.set(b, (bins.get(b) ?? 0) + 1); }
  const most = Math.max(...bins.values());
  const line = (v: number, tag: string, y: number, dash?: boolean) => (
    <g><line x1={x(v)} x2={x(v)} y1={y + 4} y2={120} stroke="var(--foreground)" strokeWidth={1.5} strokeDasharray={dash ? '4 3' : undefined} />
      <text x={x(v)} y={y} fontSize={11} fontWeight={600} textAnchor="middle" fill="var(--foreground)">{tag}</text></g>
  );
  const ticks = top > 1000 ? [0, 500, 1000, 1500, 2000, 2500] : [0, 25, 50, 75, 100, 125, 150];
  return (
    <Figure
      controls={<>
        <div className="stats">
          <div><span>p50 · typical</span><b className="num">{Math.round(p50)} ms</b></div>
          <div><span>p95 · slow end</span><b className="num">{Math.round(p95)} ms</b></div>
          <div><span>average</span><b className="num">{Math.round(avg)} ms</b></div>
        </div>
        <Range label="Add slow requests" value={slow} min={0} max={8} onChange={setSlow} />
      </>}
      caption={<>{real.latencies.length} real searches. Add a few slow ones: the <b>average</b> jumps to a time nobody had. <b>p50</b> stays. <b>p95</b> jumps once more than 1 in 20 are slow.</>}>
      <svg viewBox={`0 0 ${W} 140`}>
        <line x1={10} x2={W - 10} y1={120} y2={120} stroke="var(--border-strong)" />
        {[...bins].map(([b, n]) => <rect key={b} x={b - 2.5} y={120 - (n / most) * 85} width={5} height={(n / most) * 85} fill="var(--muted-foreground)" opacity={0.7} rx={1} />)}
        {line(p50, 'p50', 12)}{line(p95, 'p95', 26)}{line(avg, 'avg', 40, true)}
        {ticks.filter(v => v <= top).map(v => <text key={v} x={x(v)} y={134} fontSize={10} textAnchor="middle" fill="var(--muted-foreground)">{v} ms</text>)}
      </svg>
    </Figure>
  );
}
