// Chapter 4: job queues, as pictures. One picture for the queue and the one question per file → Noor's 3,000 files, live.
// Everything here is a simulation with rules you can read (the Line class below), or BullMQ's real key names.
// The steps run the same ideas on a real Redis.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Kind, Range, Walk, useTicker } from './kit.tsx';

const fmt = (n: number) => Math.round(n).toLocaleString('en');
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fade = (on: boolean, delay = 0): CSSProperties => ({ opacity: on ? 1 : 0, transition: `opacity .5s ${on ? delay : 0}ms` });
const id4 = (i: number) => String(i + 1).padStart(4, '0');

function Txt({ x, y, children, size = 11.5, muted, bold, mono, anchor, style }: { x: number; y: number; children: ReactNode; size?: number; muted?: boolean; bold?: boolean; mono?: boolean; anchor?: 'middle' | 'end'; style?: CSSProperties }) {
  return <text x={x} y={y} fontSize={size} fontWeight={bold ? 700 : 400} textAnchor={anchor} fill={muted ? 'var(--muted-foreground)' : 'var(--foreground)'}
    fontFamily={mono ? 'JetBrains Mono, monospace' : undefined} style={style}>{children}</text>;
}
/** A browser window: Noor's upload page. */
const Browser = ({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children: ReactNode }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={8} fill="var(--background)" stroke="var(--foreground)" />
    <line x1={x} x2={x + w} y1={y + 20} y2={y + 20} stroke="var(--border-strong)" />
    {[0, 1, 2].map(i => <circle key={i} cx={x + 11 + i * 9} cy={y + 10} r={2.6} fill="var(--border-strong)" />)}
    <Txt x={x + 44} y={y + 14} size={10} muted mono>simai / upload</Txt>
    {children}
  </g>
);

/** Thousands of files as small squares, drawn on a canvas. `state(i)` picks each square's colour from `colors` (CSS variables). */
function DotGrid({ n, cols, state, colors, cell = 5, gap = 1.6 }: { n: number; cols: number; state: (i: number) => number; colors: string[]; cell?: number; gap?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rows = Math.ceil(n / cols), W = cols * (cell + gap), H = rows * (cell + gap);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
    const g = c.getContext('2d')!, css = getComputedStyle(c);
    const fills = colors.map(v => (v.startsWith('--') ? css.getPropertyValue(v).trim() : v));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < n; i++) { g.fillStyle = fills[state(i)]!; g.fillRect((i % cols) * (cell + gap), Math.floor(i / cols) * (cell + gap), cell, cell); }
  });
  return <canvas ref={ref} style={{ width: '100%', aspectRatio: `${W} / ${H}`, display: 'block' }} />;
}

// ---------------------------------------------------------------- the simulation every moving visual shares
// Readable rules: a worker reads a file (0.2 s of its own time), then embeds it on the embedding model, which works on
// 4 files at once (0.8 s each). A job that throws is tried again after 1 s, then 2 s; after 3 tries it's failed.
// A killed worker's job stays “active” until its lock runs out (30 s), then goes back in the queue.
const RULES = { read: 0.2, embed: 0.8, slots: 4, tries: 3, lock: 30, check: 0.05 }; // check: fingerprint a file, look it up
const S = { Wait: 0, Run: 1, Done: 2, Retry: 3, Failed: 4, Orphan: 5 } as const;
type S = (typeof S)[keyof typeof S];
type Worker = { phase: 'idle' | 'read' | 'slot' | 'embed' | 'dead'; t: number; job: number; leaving: boolean; n: number };
type LineOpts = { n: number; workers: number; broken?: number[]; flaky?: (i: number) => boolean; copies?: number[]; again?: boolean };

class Line {
  now = 0; busy = 0; done = 0; failed = 0; stalled = 0; embedded = 0; copies = 0; same = 0;
  status: Uint8Array; tries: Uint8Array; until: Float64Array;
  reason = new Map<number, string>();
  queue: number[]; head = 0;
  workers: Worker[] = [];
  broken: Set<number>; copy: Set<number>; flaky: (i: number) => boolean; o: LineOpts;
  constructor(o: LineOpts) {
    this.o = o;
    this.status = new Uint8Array(o.n); this.tries = new Uint8Array(o.n); this.until = new Float64Array(o.n);
    this.queue = Array.from({ length: o.n }, (_, i) => i);
    this.broken = new Set(o.broken ?? []); this.copy = new Set(o.copies ?? []); this.flaky = o.flaky ?? (() => false);
    this.setWorkers(o.workers);
  }
  get alive() { return this.workers.filter(w => w.phase !== 'dead' && !w.leaving); }
  setWorkers(k: number) {
    const alive = this.alive;
    for (let i = alive.length; i < k; i++) this.workers.push({ phase: 'idle', t: 0, job: -1, leaving: false, n: this.workers.length + 1 });
    alive.slice(k).forEach(w => (w.leaving = true)); // finishes the job in hand, then stops
  }
  /** Pull the plug on a busy worker: no goodbye. Its job stays active until the lock runs out. */
  kill() {
    const w = this.workers.find(w => w.phase !== 'dead' && w.job >= 0) ?? this.alive[0];
    if (!w) return;
    if (w.phase === 'embed') this.busy--;
    if (w.job >= 0) { this.status[w.job] = S.Orphan; this.until[w.job] = this.now + RULES.lock; }
    w.phase = 'dead'; w.job = -1;
  }
  private fail(job: number, why: string) {
    const t = ++this.tries[job]!;
    if (t >= RULES.tries) { this.status[job] = S.Failed; this.failed++; this.reason.set(job, why); }
    else { this.status[job] = S.Retry; this.until[job] = this.now + 2 ** (t - 1); } // wait 1 s, then 2 s
  }
  step(dt: number) {
    for (let left = dt; left > 1e-9; left -= 0.05) this.tick(Math.min(0.05, left));
  }
  private tick(dt: number) {
    this.now += dt;
    // Retries whose wait is over, and orphaned jobs whose lock ran out, go to the back of the queue.
    for (let i = 0; i < this.o.n; i++) {
      const s = this.status[i];
      if ((s === S.Retry || s === S.Orphan) && this.until[i]! <= this.now) {
        if (s === S.Orphan) this.stalled++;
        this.status[i] = S.Wait; this.queue.push(i);
      }
    }
    for (const w of this.workers) {
      if (w.phase === 'dead') continue;
      if (w.phase === 'idle') {
        if (w.leaving) { w.phase = 'dead'; continue; }
        if (this.head < this.queue.length) {
          w.job = this.queue[this.head++]!; w.phase = 'read'; this.status[w.job] = S.Run;
          // A copy, or a file seen before, needs only its fingerprint checked; the rest are read in full.
          w.t = (this.o.again || this.copy.has(w.job)) && !this.broken.has(w.job) ? RULES.check : RULES.read;
        }
        continue;
      }
      if (w.phase === 'read' && (w.t -= dt) <= 0) {
        if (this.broken.has(w.job)) { this.fail(w.job, 'Invalid PDF structure.'); w.phase = 'idle'; w.job = -1; }
        else if (this.o.again || this.copy.has(w.job)) { // nothing to embed
          if (this.o.again) this.same++; else this.copies++;
          this.status[w.job] = S.Done; this.done++; w.phase = 'idle'; w.job = -1;
        } else w.phase = 'slot';
      }
      if (w.phase === 'slot' && this.busy < RULES.slots) { this.busy++; w.phase = 'embed'; w.t = RULES.embed; }
      else if (w.phase === 'embed' && (w.t -= dt) <= 0) {
        this.busy--;
        if (this.flaky(w.job) && this.tries[w.job] === 0) this.fail(w.job, 'embedder busy (503)');
        else { this.status[w.job] = S.Done; this.done++; this.embedded++; }
        w.phase = 'idle'; w.job = -1;
      }
    }
  }
  count(s: S) { let k = 0; for (let i = 0; i < this.o.n; i++) if (this.status[i] === s) k++; return k; }
}

/** A Line that moves on its own: `speed` simulated seconds per real second. `make` builds a fresh one on reset. */
function useLine(make: () => Line, running: boolean, speed: number) {
  const line = useRef<Line>(null as unknown as Line);
  if (!line.current) line.current = make();
  const [, redraw] = useState(0);
  useTicker(running, dt => { line.current.step(dt * speed); redraw(x => x + 1); });
  return { line: line.current, reset: () => { line.current = make(); redraw(x => x + 1); }, redraw: () => redraw(x => x + 1) };
}

const FILES = 3000;

// ================================================================ Every file, one question
// The whole chapter in one picture: the page only adds jobs to a queue in Redis; a worker takes the oldest and asks one
// question of it. The fingerprints are step 5's (SHA-256 of the bytes, first 6 characters); the retries are BullMQ's.
type Cell = 'new' | 'copy' | 'version' | 'same' | 'gone';
type CaseState = { time: string; act: string; name: string; fp: string | null; cell: Cell | null; queue: string; failed?: string; note?: string; foot?: string;
  list: [string, string][]; chunks: { fp: string; cites: string; on: boolean }[]; embedded: number };
const C = 'contract-0002.md', C1 = 'contract-0002 (1).md', V1 = '1de6a0', V2 = 'ff1b7b';
const CASES: CaseState[] = [
  { time: '09:00', act: 'Noor uploads 3,000 contracts', name: '', fp: null, cell: null, queue: '3,000 jobs, oldest first', list: [], chunks: [], embedded: 0 },
  { time: '09:00', act: 'Noor uploads', name: C, fp: V1, cell: 'new', queue: 'oldest first', list: [[C, V1]], chunks: [{ fp: V1, cites: C, on: true }], embedded: 5 },
  { time: '10:00', act: 'Noor uploads it again', name: C, fp: V1, cell: 'same', queue: 'oldest first', list: [[C, V1]], chunks: [{ fp: V1, cites: C, on: true }], embedded: 5 },
  { time: '11:00', act: 'Legal edits it', name: C, fp: V2, cell: 'version', queue: 'oldest first', list: [[C, V2]], chunks: [{ fp: V2, cites: C, on: true }, { fp: V1, cites: C, on: false }], embedded: 10 },
  { time: '12:00', act: 'Someone saves it again', name: C1, fp: V2, cell: 'copy', queue: 'oldest first', list: [[C, V2], [C1, V2]], chunks: [{ fp: V2, cites: C, on: true }], embedded: 10 },
  { time: '14:00', act: 'Noor deletes it, and the copy', name: C, fp: null, cell: 'gone', queue: 'oldest first', list: [], chunks: [{ fp: V2, cites: C, on: false }], embedded: 10 },
  { time: '09:00', act: 'A broken PDF', name: 'contract-0042.pdf', fp: null, cell: null, queue: 'oldest first', failed: 'c-0042.pdf · 3 tries', note: 'threw: “Invalid PDF structure.”', foot: 'tried again after 1 s, then 2 s', list: [], chunks: [{ fp: V2, cites: C, on: false }], embedded: 10 },
];
const Y = 84; // the worker's half sits below the queue strip
const CELLS: [Cell, x: number, y: number, w: number, title: string, action: string][] = [
  ['new', 312, 58 + Y, 134, 'a new file', 'embed it'],
  ['copy', 452, 58 + Y, 134, 'a copy', 'no embedding'],
  ['version', 312, 128 + Y, 134, 'a new version', 'embed, drop old chunks'],
  ['same', 452, 128 + Y, 134, 'the same file', 'nothing to do'],
  ['gone', 312, 198 + Y, 274, 'file deleted', 'drop the name; drop the chunks if no name is left'],
];

export function FileCases() {
  const [at, setAt] = useState(0);
  const c = CASES[at]!;
  const say = [
    <>Noor uploads 3,000 contracts. Indexing them while she waits takes <b>50 minutes</b>. So the page only adds <b>one job per file</b> to a <b>queue</b>, and answers at once.</>,
    <>A <b>worker</b>, a separate program, takes the oldest job and asks one question. Name never seen, bytes never seen: a <b>new file</b>. Embed it.</>,
    <>The same file again. Name seen, bytes seen: <b>nothing to do</b>. No embedding.</>,
    <>Legal edits it. Name seen, bytes new: a <b>new version</b>. Embed it, drop the old chunks.</>,
    <>Saved again under a new name. Bytes seen: a <b>copy</b>. No embedding: both names share the chunks.</>,
    <>Both names are deleted. No name has those bytes now: the chunks <b>go</b>.</>,
    <>A broken PDF throws. It's tried again, then goes to the <b>failed list</b>, with the reason. The other jobs go on.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />the fingerprints and chunk counts from step file 05's run on Redis and Qdrant; BullMQ's retry rule.</>}>
      <svg viewBox={`0 0 800 ${272 + Y}`} style={{ userSelect: 'none' }}>
        {/* the page and the queue */}
        <Browser x={10} y={8} w={214} h={66}>
          <Txt x={24} y={48} bold size={13}>Upload</Txt>
          <Txt x={24} y={66} size={11}>✓ received, answered at once</Txt>
        </Browser>
        <line x1={226} x2={238} y1={41} y2={41} stroke="var(--foreground)" />
        <path d="M238 37 L244 41 L238 45 Z" fill="var(--foreground)" />
        <rect x={246} y={8} width={544} height={66} rx={10} fill="var(--background)" stroke="var(--foreground)" />
        <Txt x={260} y={30} bold size={12}>queue</Txt><Txt x={302} y={30} muted size={10.5}>in Redis · one job per upload, edit, copy or delete</Txt>
        {Array.from({ length: 10 }, (_, i) => <rect key={i} x={260 + i * 24} y={42} width={20} height={20} rx={4} fill="var(--foreground)" opacity={i === 0 && c.name ? 0.25 : 1} style={{ transition: 'opacity .3s' }} />)}
        <Txt x={508} y={57} muted size={10.5}>{c.queue}</Txt>
        <line x1={636} x2={636} y1={18} y2={64} stroke="var(--border)" />
        <Txt x={650} y={30} bold size={12}>failed</Txt>
        <Txt x={650} y={56} mono size={10} muted={!c.failed}>{c.failed ?? '(none)'}</Txt>
        <path d={`M270 74 V${Y + 6} H200 V${Y + 28}`} fill="none" stroke="var(--border-strong)" style={fade(!!c.name)} />
        <path d={`M196 ${Y + 26} L200 ${Y + 33} L204 ${Y + 26} Z`} fill="var(--border-strong)" style={fade(!!c.name)} />

        <g transform={`translate(0 ${Y})`}>
          {/* the job the worker took */}
          <Txt x={10} y={22} muted size={10.5}>A WORKER TAKES A JOB</Txt>
          <rect x={10} y={34} width={214} height={130} rx={10} fill="var(--background)" stroke="var(--foreground)" />
          <Txt x={24} y={58} mono muted size={11}>{c.time}</Txt>
          <Txt x={24} y={80} size={12.5}>{c.act}</Txt>
          {c.name ? <>
            <g transform="translate(24 94)" opacity={c.fp ? 1 : 0.35}>
              <path d="M0 2 Q0 0 2 0 H13 L19 6 V24 Q19 26 17 26 H2 Q0 26 0 24 Z" fill="var(--background)" stroke="var(--foreground)" />
              {[9, 14, 19].map(y => <line key={y} x1={4} x2={y === 19 ? 11 : 15} y1={y} y2={y} stroke="var(--foreground)" strokeWidth={1.3} />)}
              {!c.fp && !c.note && <line x1={-3} x2={22} y1={28} y2={-2} stroke="var(--foreground)" strokeWidth={1.6} />}
            </g>
            <Txt x={52} y={106} mono bold size={11.5}>{c.name}</Txt>
            <Txt x={52} y={124} mono muted size={c.note ? 10 : 11}>{c.note ?? (c.fp ? `fingerprint ${c.fp}…` : 'gone')}</Txt>
            <Txt x={24} y={152} muted size={10.5}>{c.foot ?? (c.fp ? 'fingerprint: a code from the bytes' : 'the job only names the file')}</Txt>
          </> : <Txt x={24} y={112} muted size={11}>the workers start on the queue</Txt>}

          {/* the one question */}
          <Txt x={242} y={22} muted size={10.5}>IT ASKS ONE QUESTION</Txt>
          <Txt x={379} y={50} anchor="middle" muted size={10.5}>bytes never seen</Txt>
          <Txt x={519} y={50} anchor="middle" muted size={10.5}>bytes seen</Txt>
          <Txt x={304} y={86} anchor="end" muted size={10.5}>name</Txt><Txt x={304} y={99} anchor="end" muted size={10.5}>never seen</Txt>
          <Txt x={304} y={163} anchor="end" muted size={10.5}>name seen</Txt>
          <Txt x={304} y={233} anchor="end" muted size={10.5}>file gone</Txt>
        </g>
        {CELLS.map(([key, x, y, w, title, action]) => {
          const on = c.cell === key;
          return <g key={key}>
            <rect x={x} y={y} width={w} height={62} rx={8} fill={on ? 'var(--foreground)' : 'var(--background)'} stroke={on ? 'var(--foreground)' : 'var(--border-strong)'} style={{ transition: 'fill .3s' }} />
            <Txt x={x + 12} y={y + 26} bold size={12} style={{ fill: on ? 'var(--background)' : 'var(--foreground)' }}>{title}</Txt>
            <Txt x={x + 12} y={y + 45} size={10.5} style={{ fill: on ? 'var(--background)' : 'var(--muted-foreground)' }}>{action}</Txt>
          </g>;
        })}

        {/* what SimAI holds */}
        <g transform={`translate(0 ${Y})`}>
          <Txt x={600} y={22} muted size={10.5}>WHAT SIMAI HOLDS</Txt>
          <rect x={600} y={34} width={190} height={84} rx={10} fill="var(--background)" stroke="var(--foreground)" />
          <Txt x={612} y={54} bold size={11.5}>file list</Txt><Txt x={664} y={54} muted size={10}>in Redis</Txt>
          {c.list.length ? c.list.map(([n, fp], i) => <Txt key={n} x={612} y={76 + i * 18} mono size={10}>{n.replace('contract-', 'c-')} → {fp}</Txt>)
            : <Txt x={612} y={76} muted size={10.5}>(empty)</Txt>}
          <rect x={600} y={128} width={190} height={130} rx={10} fill="var(--background)" stroke="var(--foreground)" />
          <Txt x={612} y={148} bold size={11.5}>chunks</Txt><Txt x={658} y={148} muted size={10}>in Qdrant</Txt>
          {c.chunks.map(({ fp, cites, on }, g) => <g key={fp} style={{ opacity: on ? 1 : 0.18, transition: 'opacity .6s' }}>
            {Array.from({ length: 5 }, (_, i) => <rect key={i} x={612 + i * 17} y={160 + g * 44} width={13} height={13} rx={3} fill="var(--foreground)" />)}
            <Txt x={612} y={189 + g * 44} mono size={9.5} muted>{fp} · cites {cites.replace('contract-', 'c-')}</Txt>
          </g>)}
          {!c.chunks.length && <Txt x={612} y={172} muted size={10.5}>(empty)</Txt>}
          <Txt x={612} y={248} size={10.5}>embedded so far: <tspan fontWeight={700}>{c.embedded} chunks</tspan></Txt>
        </g>
      </svg>
    </Walk>
  );
}

// ================================================================ ⑦ Noor's upload, again
const RED = 'oklch(0.6 0.2 25)';
const NOOR_BROKEN = [41, 1888, 2716]; // contract-0042, -1871 and -2690: the same three as the real upload (data/make-legal.ts)
const NOOR_COPIES = Array.from({ length: 30 }, (_, k) => 99 + k * 100); // “contract-0099 (1).md” …: the same bytes as the file before
const flaky = (i: number) => (i * 2654435761) % 997 < 10; // about 1 file in 100 gets a 503 on its first try
const GRID_COLORS = ['--muted', '--foreground', '--success', '--warning', RED, '--foreground'];
const LEGEND: [S, string][] = [[S.Wait, 'waiting'], [S.Run, 'running'], [S.Retry, 'to retry'], [S.Done, 'done'], [S.Failed, 'failed']];

export function NoorUpload() {
  const [workers, setWorkers] = useState(6);
  const [running, setRunning] = useState(false);
  const again = useRef(false); // the second upload of the same 3,000 files
  const make = () => new Line({ n: FILES, workers, broken: NOOR_BROKEN, flaky: again.current ? undefined : flaky, copies: NOOR_COPIES, again: again.current });
  const { line, reset, redraw } = useLine(make, running, 30);
  const finished = line.done + line.failed === FILES;
  useEffect(() => { if (finished) setRunning(false); }, [finished]);
  useEffect(() => { line.setWorkers(workers); redraw(); }, [workers]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = (s: S) => line.count(s), alive = line.alive.length;
  const orphans = n(S.Orphan), started = line.now > 0;
  const restart = (second: boolean) => { again.current = second; reset(); setRunning(second); };
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(220px, 1fr)', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="muted" style={{ fontSize: 11.5 }}>NOOR'S 3,000 FILES · one square each</div>
          <DotGrid n={FILES} cols={75} cell={6} gap={1.8} colors={GRID_COLORS} state={i => line.status[i]!} />
          <div className="chip-list">{LEGEND.map(([s, name]) => <span key={name} className="tok" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <i style={{ width: 8, height: 8, borderRadius: 2, background: GRID_COLORS[s]!.startsWith('--') ? `var(${GRID_COLORS[s]})` : GRID_COLORS[s] }} />{name} {fmt(n(s) + (s === S.Run ? orphans : 0))}</span>)}</div>
        </div>
        <div className="doc" style={{ display: 'grid', gap: 8, fontSize: 12.5 }}>
          <span className="mono muted" style={{ fontSize: 10.5 }}>simai / upload · Noor's page</span>
          <b style={{ fontSize: 14 }}>{!started ? '3,000 files selected' : again.current ? '✓ 3,000 files received (again)' : '✓ 3,000 files received'}</b>
          <div className="bar"><i style={{ width: `${(line.done + line.failed) / FILES * 100}%` }} /></div>
          <div className="stats" style={{ gap: 16 }}>
            <div><span>done</span><b className="mono">{fmt(line.done)}</b></div>
            <div><span>left</span><b className="mono">{fmt(FILES - line.done - line.failed)}</b></div>
            <div><span>failed</span><b className="mono">{line.failed}</b></div>
            <div><span>time</span><b className="mono">{mmss(line.now)}</b></div>
          </div>
          <span>embedded <b className="mono">{fmt(line.embedded)}</b>
            {again.current ? <> · unchanged, skipped <b className="mono">{fmt(line.same)}</b></> : <> · copies, not embedded <b className="mono">{line.copies}</b></>}</span>
          {orphans > 0 && <span className="muted">{orphans} job{orphans > 1 ? 's' : ''} held by a dead worker: back in the queue when the lock runs out</span>}
          {line.stalled > 0 && !orphans && <span className="muted">{line.stalled} stalled job{line.stalled > 1 ? 's' : ''} put back and done by another worker</span>}
          {line.failed > 0 && <div style={{ display: 'grid', gap: 3, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <b>Failed, with the reason</b>
            {[...line.reason].map(([i, why]) => <span key={i} className="mono" style={{ fontSize: 11 }}>contract-{id4([41, 1870, 2689][NOOR_BROKEN.indexOf(i)] ?? i)}.pdf · {why} · 3 tries</span>)}
          </div>}
          {finished && <b>{again.current ? 'Every job ran; nothing was embedded twice.' : 'Every file is in, once, or listed here with why not.'}</b>}
        </div>
      </div>
      <div className="ctrl">
        {finished
          ? <button className="btn default sm" onClick={() => restart(!again.current)}>{again.current ? 'Start over' : 'Upload all again'}</button>
          : <button className="btn default sm" onClick={() => setRunning(r => !r)}>{running ? 'Pause' : started ? 'Continue' : 'Upload 3,000 files'}</button>}
        <button className="btn ghost sm" onClick={() => { line.kill(); redraw(); }} disabled={!started || finished || alive === 0}>Kill a worker</button>
        <Range label="workers" value={workers} min={1} max={12} onChange={setWorkers} />
        <button className="btn ghost sm" onClick={() => { setRunning(false); restart(false); }} disabled={!started}>Reset</button>
      </div>
      <div className="cap"><Kind k="simulated" />reading 0.2 s, embedding 0.8 s, the model works on 4 files at once; Noor's real 3 broken PDFs and 30 copies; 1 file in 100 busy on its first try. 30 times faster. Step file 08 runs it for real.</div>
    </div>
  );
}
