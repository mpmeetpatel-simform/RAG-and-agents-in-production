// Chapter 5: job queues, as pictures. A day of files → the job board (queue, workers, retries, a crash, all in Redis)
// → more workers → one question per file → Noor's 3,000 files, live.
// Everything here is a simulation with rules you can read (the Line class below), or BullMQ's real key names.
// The steps run the same ideas on a real Redis.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Kind, Range, Walk, useTicker } from './kit.tsx';

const fmt = (n: number) => Math.round(n).toLocaleString('en');
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fade = (on: boolean, delay = 0): CSSProperties => ({ opacity: on ? 1 : 0, transition: `opacity .5s ${on ? delay : 0}ms` });
const glide = (x: number, y: number, ms = 700): CSSProperties => ({ transform: `translate(${x}px, ${y}px)`, transition: `transform ${ms}ms cubic-bezier(.4,0,.2,1), opacity .5s` });
const id4 = (i: number) => String(i + 1).padStart(4, '0');

function Txt({ x, y, children, size = 11.5, muted, bold, mono, anchor, style }: { x: number; y: number; children: ReactNode; size?: number; muted?: boolean; bold?: boolean; mono?: boolean; anchor?: 'middle' | 'end'; style?: CSSProperties }) {
  return <text x={x} y={y} fontSize={size} fontWeight={bold ? 700 : 400} textAnchor={anchor} fill={muted ? 'var(--muted-foreground)' : 'var(--foreground)'}
    fontFamily={mono ? 'JetBrains Mono, monospace' : undefined} style={style}>{children}</text>;
}
const Box = ({ x, y, w, h, dark, dashed, faint }: { x: number; y: number; w: number; h: number; dark?: boolean; dashed?: boolean; faint?: boolean }) =>
  <rect x={x} y={y} width={w} height={h} rx={8} fill={dark ? 'var(--foreground)' : 'var(--background)'} stroke={faint ? 'var(--border-strong)' : 'var(--foreground)'} strokeDasharray={dashed ? '4 3' : undefined} />;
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

// ================================================================ The job board: queue, workers, retries, a crash
// One picture for the whole idea. The upload page only adds jobs; two workers take them; Redis holds the four lists.
// Job 3 is a broken PDF (retried, then failed); worker B crashes on job 2 (its lock runs out, job 2 goes back).
type Row = 'wait' | 'active' | 'completed' | 'failed';
type Board = Record<Row, number[]> & { page: string; a: string; b: string; bDead?: boolean; restart?: boolean; notes: Partial<Record<Row, string>> };
const BOARD: Board[] = [
  { wait: [1, 2, 3, 4], active: [], completed: [], failed: [], page: '✓ 4 files received', a: 'waiting for a job', b: 'waiting for a job', notes: { wait: 'one job per file, oldest first' } },
  { wait: [3, 4], active: [1, 2], completed: [], failed: [], page: '✓ 4 files received', a: 'job 1 · read → cut → embed → store', b: 'job 2 · read → cut → embed → store', notes: { active: 'each job is locked to its worker' } },
  { wait: [4, 3], active: [2], completed: [1], failed: [], page: '1 of 4 done', a: 'job 3 threw: “Invalid PDF structure.”', b: 'job 2 · still working', notes: { wait: 'job 3: try again in 1 s, then 2 s' } },
  { wait: [3], active: [2, 4], completed: [1], failed: [], page: '1 of 4 done', a: 'job 4 · read → cut → embed → store', b: 'crashed', bDead: true, notes: { active: 'job 2: nobody renews its lock' } },
  { wait: [3, 2], active: [], completed: [1, 4], failed: [], page: '2 of 4 done', a: 'waiting for a job', b: 'crashed', bDead: true, notes: { wait: 'job 2 is back: its lock ran out (30 s)' } },
  { wait: [], active: [], completed: [1, 4, 2], failed: [3], page: '3 of 4 done · 1 failed', a: 'job 2 again: stored once', b: 'crashed', bDead: true, notes: { failed: '3 tries: “Invalid PDF structure.”' } },
  { wait: [], active: [], completed: [1, 4, 2], failed: [3], page: '3 of 4 done · 1 failed', a: 'restarting…', b: 'restarting…', bDead: true, restart: true, notes: { failed: '3 tries: “Invalid PDF structure.”' } },
];
const BOARD_ROWS: [Row, string, number][] = [['wait', 'waiting', 72], ['active', 'working', 128], ['completed', 'done', 184], ['failed', 'failed', 240]];

export function JobBoard() {
  const [at, setAt] = useState(0);
  const st = BOARD[at]!;
  const say = [
    <>Noor uploads. The page doesn't index anything: it adds <b>one job per file</b> to a <b>queue</b>, and answers at once.</>,
    <>Two <b>workers</b>, each its own program, take the oldest jobs and run chapter 4's four steps. A job is <b>locked</b> to its worker, so no other worker takes it.</>,
    <>Job 3 is a broken PDF: it throws. It goes back in the queue to <b>try again</b>, a little later.</>,
    <>Worker B <b>crashes</b> halfway through job 2. Job 2 stays in “working”, and nobody renews its lock.</>,
    <>After 30 s the lock runs out: job 2 goes <b>back in the queue</b>.</>,
    <>Worker A does job 2 again: safe, storing it <b>replaces</b> the old copy. Job 3 failed 3 times: it goes to the <b>failed list</b>, with the reason.</>,
    <>Restart the app: everything is still here. The queue lives in <b>Redis</b>, not in the app.</>,
  ];
  const where = (id: number): [number, number] => {
    for (const [k, , y] of BOARD_ROWS) { const i = st[k].indexOf(id); if (i >= 0) return [400 + i * 34, y - 16]; }
    return [400, 56];
  };
  const dim = { opacity: st.restart ? 0.35 : 1, transition: 'opacity .4s' };
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />BullMQ's real lists and its 30 s lock. Step files 02, 06 and 07 run this on your own Redis.</>}>
      <svg viewBox="0 0 800 280" style={{ userSelect: 'none' }}>
        <g style={dim}>
          <Browser x={10} y={8} w={240} h={78}>
            <Txt x={24} y={50} bold size={13}>Upload</Txt>
            <Txt x={24} y={70} size={11.5}>{st.page}</Txt>
          </Browser>
          {(['A', 'B'] as const).map((n, i) => {
            const dead = n === 'B' && st.bDead;
            return <g key={n}>
              <Box x={10} y={100 + i * 88} w={240} h={76} dashed={dead} faint={dead} />
              <Txt x={24} y={124 + i * 88} bold muted={dead}>worker {n}</Txt>
              <Txt x={24} y={148 + i * 88} size={10.5} muted={dead || (n === 'A' ? st.a : st.b) === 'waiting for a job'}>{n === 'A' ? st.a : st.b}</Txt>
            </g>;
          })}
        </g>
        <rect x={276} y={8} width={516} height={264} rx={10} fill="var(--background)" stroke="var(--foreground)" />
        <Txt x={290} y={30} bold>Redis</Txt><Txt x={336} y={30} muted size={10.5}>its own program: the queue lives here</Txt>
        {BOARD_ROWS.map(([k, label, y]) => <g key={k}>
          <line x1={286} x2={782} y1={y + 20} y2={y + 20} stroke="var(--border)" />
          <Txt x={290} y={y - 2} bold size={12}>{label}</Txt>
          <Txt x={290} y={y + 12} mono muted size={9.5}>bull:index:{k}</Txt>
          <Txt x={560} y={y + 2} muted size={10.5} style={fade(!!st.notes[k])}>{st.notes[k] ?? ''}</Txt>
        </g>)}
        {[1, 2, 3, 4].map(id => { const [x, y] = where(id), failed = st.failed.includes(id); return <g key={id} style={glide(x, y)}>
          <rect width={28} height={24} rx={5} fill={failed ? 'var(--background)' : 'var(--foreground)'} stroke="var(--foreground)" strokeDasharray={failed ? '3 2' : undefined} />
          <Txt x={14} y={16} anchor="middle" mono bold style={{ fill: failed ? 'var(--foreground)' : 'var(--background)' }}>{id}</Txt>
        </g>; })}
      </svg>
    </Walk>
  );
}

// ================================================================ More workers, up to a point
// Readable rules: a worker reads a file for 0.2 s, then embeds it for 0.8 s; the embedding model takes 4 files at once.
const perSecond = (w: number) => Math.min(w / (RULES.read + RULES.embed), RULES.slots / RULES.embed);
const KNEE = Math.ceil(RULES.slots * (RULES.read + RULES.embed) / RULES.embed); // 5

export function Workers() {
  const [w, setW] = useState(1);
  const rate = perSecond(w), minutes = FILES / rate / 60, busy = rate * RULES.embed / RULES.slots;
  const used = busy * RULES.slots; // embedding slots in use, on average
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 14 }}>
        <div className="stats">
          <div><span>workers</span><b className="num">{w}</b></div>
          <div><span>3,000 files take</span><b className="num">{minutes.toFixed(0)} min</b></div>
          <div><span>embedding model busy</span><b className="num">{Math.round(busy * 100)}%</b></div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <span className="muted">embedding model · 4 files at once</span>
          {Array.from({ length: RULES.slots }, (_, i) => <span key={i} style={{ width: 30, height: 16, borderRadius: 4, background: 'var(--muted)', overflow: 'hidden', display: 'inline-block' }}>
            <i style={{ display: 'block', height: '100%', width: `${Math.max(0, Math.min(1, used - i)) * 100}%`, background: 'var(--foreground)', transition: 'width .3s' }} /></span>)}
          <span>{w > KNEE ? <b>full: {w - KNEE} worker{w - KNEE > 1 ? 's' : ''} just wait</b> : w === KNEE ? <b>just full</b> : 'room for more'}</span>
        </div>
        <div style={{ display: 'grid', gap: 3 }}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map(k => {
            const m = FILES / perSecond(k) / 60, on = k === w;
            return <div key={k} onClick={() => setW(k)} style={{ display: 'grid', gridTemplateColumns: '72px 1fr 52px', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 11.5, height: 16 }}>
              <span className={on ? '' : 'muted'}>{k} worker{k > 1 ? 's' : ''}</span>
              <div style={{ height: 9, borderRadius: '0 4px 4px 0', background: 'var(--foreground)', opacity: on ? 0.9 : 0.22, width: `${(m / 50) * 100}%` }} />
              <span className="mono">{on || k === 1 || k === KNEE ? `${m.toFixed(0)} min` : ''}</span>
            </div>;
          })}
        </div>
      </div>
      <div className="ctrl"><Range label="workers" value={w} min={1} max={12} onChange={setW} /></div>
      <div className="cap"><Kind k="simulated" />reading 0.2 s, embedding 0.8 s, the model works on 4 files at once. <Kind k="computed" />the times, from those rules. Step file 04 measures the same on Redis.</div>
    </div>
  );
}

// ================================================================ A day of files
// What arrives at SimAI on one day, and what chapter 4's code does with each. Every “chapter 4” answer follows from its
// code: one loop in the upload request (stops at the first error), skip a file whose name and bytes are stored,
// otherwise delete the file's chunks and store the new ones, and nothing at all for a deleted file.
const DAY: [time: string, what: string, today: string, ok: boolean][] = [
  ['09:00', 'Noor uploads 3,000 contracts', 'the page gives up after a minute', false],
  ['', '… 3 of them are broken PDFs', 'the loop stops at the first: the files after it never go in', false],
  ['', '… 30 are the same contract twice, under a second name', 'stored twice: search finds both', false],
  ['09:02', 'Noor, unsure, uploads them all again', 'the first run is still going: the same files, twice at once', false],
  ['11:00', 'Legal edits a contract', 'its old chunks are replaced ✓', true],
  ['14:00', 'Legal deletes an expired contract', 'its chunks stay: SimAI still quotes it', false],
];
const RED = 'oklch(0.6 0.2 25)';

export function DayOfFiles() {
  const [at, setAt] = useState(0);
  const say = [
    <>A normal day, once <b>every team</b> uploads to SimAI.</>,
    <>What <b>chapter 4's code</b> does with each.</>,
    <>It handles <b>one</b> of the six. This chapter handles all of them.</>,
  ];
  const ROW = 40, TOP = 46;
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />one day at SimAI. What chapter 4 does follows from its code (lib/rag.ts).</>}>
      <svg viewBox={`0 0 800 ${TOP + DAY.length * ROW + 4}`} style={{ userSelect: 'none' }}>
        <Txt x={10} y={24} muted size={10.5}>WHAT ARRIVES</Txt>
        <Txt x={430} y={24} muted size={10.5} style={fade(at >= 1)}>CHAPTER 4'S CODE</Txt>
        {DAY.map(([time, what, today, ok], i) => {
          const y = TOP + i * ROW;
          return <g key={i}>
            <rect x={4} y={y - 4} width={792} height={ROW - 6} rx={7} fill={at >= 2 && !ok ? 'var(--muted)' : 'none'} style={{ transition: 'fill .5s' }} />
            <Txt x={14} y={y + 19} mono muted size={11}>{time}</Txt>
            <Txt x={70} y={y + 19} size={12.5} bold={!what.startsWith('…')}>{what}</Txt>
            <g style={fade(at >= 1, i * 120)}>
              <circle cx={436} cy={y + 15} r={4.5} fill={ok ? 'var(--success)' : RED} />
              <Txt x={450} y={y + 19} size={12}>{today}</Txt>
            </g>
          </g>;
        })}
      </svg>
    </Walk>
  );
}

// ================================================================ Every file, one question
// One file's day, as step 5 runs it for real. The fingerprints are step 5's (SHA-256 of the bytes, first 6 characters).
type Cell = 'new' | 'copy' | 'version' | 'same' | 'gone';
type CaseState = { time: string; act: string; name: string; fp: string | null; cell: Cell;
  list: [string, string][]; chunks: { fp: string; cites: string; on: boolean }[]; embedded: number };
const C = 'contract-0002.md', C1 = 'contract-0002 (1).md', V1 = '1de6a0', V2 = 'ff1b7b';
const CASES: CaseState[] = [
  { time: '09:00', act: 'Noor uploads', name: C, fp: V1, cell: 'new', list: [[C, V1]], chunks: [{ fp: V1, cites: C, on: true }], embedded: 5 },
  { time: '10:00', act: 'Noor uploads it again', name: C, fp: V1, cell: 'same', list: [[C, V1]], chunks: [{ fp: V1, cites: C, on: true }], embedded: 5 },
  { time: '11:00', act: 'Legal edits it', name: C, fp: V2, cell: 'version', list: [[C, V2]], chunks: [{ fp: V2, cites: C, on: true }, { fp: V1, cites: C, on: false }], embedded: 10 },
  { time: '12:00', act: 'Someone saves it again', name: C1, fp: V2, cell: 'copy', list: [[C, V2], [C1, V2]], chunks: [{ fp: V2, cites: C, on: true }], embedded: 10 },
  { time: '14:00', act: 'Noor deletes it', name: C, fp: null, cell: 'gone', list: [[C1, V2]], chunks: [{ fp: V2, cites: C1, on: true }], embedded: 10 },
  { time: '15:00', act: '…and deletes the copy', name: C1, fp: null, cell: 'gone', list: [], chunks: [{ fp: V2, cites: C1, on: false }], embedded: 10 },
];
const CELLS: [Cell, x: number, y: number, w: number, title: string, action: string][] = [
  ['new', 312, 58, 134, 'a new file', 'embed it'],
  ['copy', 452, 58, 134, 'a copy', 'no embedding'],
  ['version', 312, 128, 134, 'a new version', 'embed, drop old chunks'],
  ['same', 452, 128, 134, 'the same file', 'nothing to do'],
  ['gone', 312, 198, 274, 'file deleted', 'drop the name; drop the chunks if no name is left'],
];

export function FileCases() {
  const [at, setAt] = useState(0);
  const c = CASES[at]!;
  const say = [
    <>A file arrives. Name never seen, bytes never seen: a <b>new file</b>. Embed it.</>,
    <>The same file again. Name seen, bytes seen: <b>nothing to do</b>. No embedding.</>,
    <>Legal edits it. Name seen, bytes new: a <b>new version</b>. Embed it, drop the old chunks.</>,
    <>Saved again under a new name. Bytes seen: a <b>copy</b>. No embedding: both names share the chunks.</>,
    <>The original is deleted. The copy still has those bytes, so the chunks <b>stay</b>, and now cite the copy.</>,
    <>The copy is deleted too. No name has those bytes: the chunks <b>go</b>.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />the fingerprints and chunk counts from step file 05's run, which does exactly this on Redis and Qdrant.</>}>
      <svg viewBox="0 0 800 272" style={{ userSelect: 'none' }}>
        {/* the event */}
        <Txt x={10} y={22} muted size={10.5}>WHAT ARRIVES</Txt>
        <rect x={10} y={34} width={214} height={130} rx={10} fill="var(--background)" stroke="var(--foreground)" />
        <Txt x={24} y={58} mono muted size={11}>{c.time}</Txt>
        <Txt x={24} y={80} size={12.5}>{c.act}</Txt>
        <g transform="translate(24 94)" opacity={c.fp ? 1 : 0.35}>
          <path d="M0 2 Q0 0 2 0 H13 L19 6 V24 Q19 26 17 26 H2 Q0 26 0 24 Z" fill="var(--background)" stroke="var(--foreground)" />
          {[9, 14, 19].map(y => <line key={y} x1={4} x2={y === 19 ? 11 : 15} y1={y} y2={y} stroke="var(--foreground)" strokeWidth={1.3} />)}
          {!c.fp && <line x1={-3} x2={22} y1={28} y2={-2} stroke="var(--foreground)" strokeWidth={1.6} />}
        </g>
        <Txt x={52} y={106} mono bold size={11.5}>{c.name}</Txt>
        <Txt x={52} y={124} mono muted size={11}>{c.fp ? `fingerprint ${c.fp}…` : 'gone'}</Txt>
        <Txt x={24} y={152} muted size={10.5}>{c.fp ? 'fingerprint: a code from the bytes' : 'the job only names the file'}</Txt>

        {/* the one question */}
        <Txt x={242} y={22} muted size={10.5}>THE WORKER ASKS</Txt>
        <Txt x={379} y={50} anchor="middle" muted size={10.5}>bytes never seen</Txt>
        <Txt x={519} y={50} anchor="middle" muted size={10.5}>bytes seen</Txt>
        <Txt x={304} y={86} anchor="end" muted size={10.5}>name</Txt><Txt x={304} y={99} anchor="end" muted size={10.5}>never seen</Txt>
        <Txt x={304} y={163} anchor="end" muted size={10.5}>name seen</Txt>
        <Txt x={304} y={233} anchor="end" muted size={10.5}>file gone</Txt>
        {CELLS.map(([key, x, y, w, title, action]) => {
          const on = c.cell === key;
          return <g key={key}>
            <rect x={x} y={y} width={w} height={62} rx={8} fill={on ? 'var(--foreground)' : 'var(--background)'} stroke={on ? 'var(--foreground)' : 'var(--border-strong)'} style={{ transition: 'fill .3s' }} />
            <Txt x={x + 12} y={y + 26} bold size={12} style={{ fill: on ? 'var(--background)' : 'var(--foreground)' }}>{title}</Txt>
            <Txt x={x + 12} y={y + 45} size={10.5} style={{ fill: on ? 'var(--background)' : 'var(--muted-foreground)' }}>{action}</Txt>
          </g>;
        })}

        {/* what SimAI holds */}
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
        <Txt x={612} y={248} size={10.5}>embedded so far: <tspan fontWeight={700}>{c.embedded} chunks</tspan></Txt>
      </svg>
    </Walk>
  );
}

// ================================================================ ⑦ Noor's upload, again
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
      <div className="cap"><Kind k="simulated" />the rules of “More workers”; Noor's real 3 broken PDFs and 30 copies; 1 file in 100 busy on its first try. 30 times faster. Step file 08 runs it for real.</div>
    </div>
  );
}
