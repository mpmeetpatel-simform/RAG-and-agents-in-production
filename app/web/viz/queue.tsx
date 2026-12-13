// Chapter 5: job queues, as pictures. A day of files → the upload that froze → take the order, cook later → the jobs
// in Redis → more workers → one question per file → retries → a crashed worker → Noor's 3,000 files, live.
// Everything here is a simulation with rules you can read (the Line class below), or BullMQ's real key names.
// The steps run the same ideas on a real Redis.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Kind, Range, Seg, Walk, useTicker } from './kit.tsx';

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

// ================================================================ ⓪ What an upload costs today
// One contract through chapter 4's four steps. The times are an illustration (about 1 s a file, mostly embedding).
const STEPS4 = [['Read', 0.1], ['Cut', 0.02], ['Embed', 0.8], ['Store', 0.08]] as const;
const SX = (i: number) => 150 + i * 160;

export function UploadToday() {
  const [at, setAt] = useState(0);
  const [t, setT] = useState(0);
  useTicker(at <= 1, dt => setT(x => (x + dt / 4) % 1.3)); // slow motion: 1 s of work takes 4 s
  let acc = 0, stage = -1;
  STEPS4.forEach(([, d], i) => { if (t >= acc && t < acc + d) stage = i; acc += d; });
  const doneOne = t >= 1;
  const tokenX = stage < 0 ? (doneOne ? SX(3) + 150 : 60) : SX(stage) + 60;
  const say = [
    <>Noor presses Upload. Each contract goes through <b>chapter 4's four steps</b>.</>,
    <>One file takes about <b>1 second</b>. Most of it is <b>embedding</b>.</>,
    <>Chapter 4 had <b>60 files</b>: about <b>1 minute</b>. Nobody minded.</>,
    <>Noor has <b>3,000</b>: about <b>50 minutes</b>. And her page waits for all of it.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />about 1 s a file. Your machine's real time per file was printed by chapter 4's step 3.</>}>
      <svg viewBox="0 0 800 210" style={{ userSelect: 'none' }}>
        <g transform="translate(36 44)">
          <path d="M0 2 Q0 0 2 0 H15 L22 7 V26 Q22 28 20 28 H2 Q0 28 0 26 Z" fill="var(--background)" stroke="var(--foreground)" />
          {[9, 14, 19].map(y => <line key={y} x1={4} x2={y === 19 ? 13 : 18} y1={y} y2={y} stroke="var(--foreground)" strokeWidth={1.4} />)}
        </g>
        <Txt x={47} y={94} anchor="middle" muted size={10.5}>contract</Txt>
        {STEPS4.map(([name, d], i) => <g key={name}>
          <rect x={SX(i)} y={36} width={120} height={46} rx={8} fill={stage === i && at <= 1 ? 'var(--foreground)' : 'var(--background)'} stroke="var(--foreground)" style={{ transition: 'fill .2s' }} />
          <Txt x={SX(i) + 60} y={64} anchor="middle" bold size={13} style={{ fill: stage === i && at <= 1 ? 'var(--background)' : 'var(--foreground)' }}>{name}</Txt>
          {i < 3 && <line x1={SX(i) + 122} x2={SX(i + 1) - 4} y1={59} y2={59} stroke="var(--foreground)" markerEnd="url(#ut-arrow)" />}
          <g style={fade(at === 1)}>
            <rect x={SX(i)} y={98} width={Math.max(3, 120 * d / 0.8)} height={10} rx={3} fill="var(--foreground)" opacity={0.8} />
            <Txt x={SX(i)} y={126} size={11} muted={name !== 'Embed'} bold={name === 'Embed'}>{d < 0.05 ? '< 0.1 s' : `${d} s`}</Txt>
          </g>
        </g>)}
        <line x1={64} x2={SX(0) - 4} y1={59} y2={59} stroke="var(--foreground)" markerEnd="url(#ut-arrow)" />
        <defs><marker id="ut-arrow" viewBox="0 0 8 8" refX={7} refY={4} markerWidth={7} markerHeight={7} orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="var(--foreground)" /></marker></defs>
        <circle cx={0} cy={0} r={6} fill="var(--foreground)" stroke="var(--background)" strokeWidth={2}
          style={{ transform: `translate(${tokenX}px, 22px)`, transition: 'transform .25s', opacity: at <= 1 ? 1 : 0 }} />
        <Txt x={150} y={18} muted size={11} style={fade(at <= 1)}>{`${Math.min(t, 1).toFixed(1)} s`}</Txt>
        <g style={fade(at >= 2)}>
          <Txt x={150} y={140} size={15}><tspan fontWeight={700}>{at >= 3 ? '3,000' : '60'} files</tspan> × 1 s = <tspan fontWeight={700}>{at >= 3 ? '50 minutes' : '1 minute'}</tspan></Txt>
          <rect x={150} y={154} width={620} height={8} rx={4} fill="var(--muted)" />
          <rect x={150} y={154} width={at >= 3 ? 620 : 620 * 60 / 3000} height={8} rx={4} fill="var(--foreground)" style={{ transition: 'width 1.2s ease' }} />
          <Txt x={150} y={188} muted size={12} style={fade(at >= 3)}>Noor's page: “Uploading…” for 50 minutes. Can it wait that long?</Txt>
        </g>
      </svg>
    </Walk>
  );
}

// ================================================================ the same pipeline, moved into a worker
export function PipelineWorker() {
  const [at, setAt] = useState(0);
  const [c, setC] = useState(0);
  useEffect(() => setC(0), [at]);
  useTicker(at >= 3, dt => setC(x => x + dt));
  const k = Math.floor(c / 3), p = (c % 3) / 3;               // job k is the one being worked on; p = how far
  const inWorker = at >= 1;
  const gx = inWorker ? 64 : 220, gy = inWorker ? 188 : 46;   // where the four steps sit
  const dotStage = p < 0.12 ? -1 : Math.min(3, Math.floor((p - 0.12) / 0.2));
  const say = [
    <>Today the <b>upload page</b> runs the four steps itself, while Noor waits.</>,
    <>Move the four steps into a <b>separate program</b>: a <b>worker</b>. Same code as chapter 4.</>,
    <>The upload page now only adds one <b>job</b> per file to a <b>queue</b> (“index contract-0001”), and answers at once.</>,
    <>The worker takes the next job, runs the four steps, and stores the chunks. Then it takes the next one.</>,
    <>Too slow? Start <b>another worker</b>. Both take jobs from the same queue.</>,
  ];
  const tickets = Array.from({ length: 7 }, (_, i) => i + (at >= 3 ? k : 0));
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />slowed down to follow one file. Step 2 shows a real job in Redis; step 8 runs this for real.</>}>
      <svg viewBox="0 0 800 368" style={{ userSelect: 'none' }}>
        <defs><marker id="pw-arrow" viewBox="0 0 8 8" refX={7} refY={4} markerWidth={7} markerHeight={7} orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="var(--foreground)" /></marker></defs>
        {/* row 1: the upload page and the queue */}
        <Browser x={10} y={14} w={180} h={110}>
          <Txt x={24} y={56} bold size={13}>Upload</Txt>
          <Txt x={24} y={80} size={11.5} muted={at < 2}>{at >= 2 ? '✓ 3,000 received' : 'Uploading…'}</Txt>
          <Txt x={24} y={100} size={10.5} muted>{at >= 2 ? 'answered at once' : 'Noor waits'}</Txt>
        </Browser>
        <g style={fade(!inWorker)}>
          <rect x={206} y={30} width={584} height={78} rx={10} fill="none" stroke="var(--border-strong)" strokeDasharray="4 3" />
          <Txt x={214} y={124} muted size={10.5}>inside the upload request</Txt>
        </g>
        <g style={fade(at >= 2)}>
          <line x1={192} x2={262} y1={69} y2={69} stroke="var(--foreground)" markerEnd="url(#pw-arrow)" />
          <rect x={268} y={30} width={330} height={80} rx={10} fill="var(--background)" stroke="var(--foreground)" />
          <Txt x={280} y={50} bold>queue</Txt><Txt x={326} y={50} muted size={10.5}>kept in Redis · oldest first →</Txt>
          {tickets.map((j, i) => {
            const taken = at >= 3 && j === k && p >= 0.12;
            const [x, y] = taken ? [18, 192] : [548 - (j - (at >= 3 ? k : 0)) * 40, 62];
            return <g key={j} style={{ ...glide(x, y, 600), opacity: (j - (at >= 3 ? k : 0)) < 7 && !(at >= 3 && j < k) && !(taken && p > 0.9) ? 1 : 0 }}>
              <rect width={32} height={38} rx={4} fill="var(--background)" stroke="var(--foreground)" />
              <Txt x={16} y={15} anchor="middle" size={8.5} muted>job</Txt>
              <Txt x={16} y={29} anchor="middle" size={9} mono bold>{id4(j)}</Txt>
            </g>;
          })}
          <path d="M564 112 V152" stroke="var(--foreground)" fill="none" markerEnd="url(#pw-arrow)" style={fade(at >= 3)} />
          <Txt x={572} y={138} muted size={10.5} style={fade(at >= 3)}>the worker takes the oldest job</Txt>
        </g>
        {/* row 2: the worker and Qdrant */}
        <g style={fade(inWorker)}>
          <rect x={10} y={156} width={640} height={92} rx={10} fill="none" stroke="var(--foreground)" />
          <Txt x={24} y={176} bold>worker</Txt><Txt x={82} y={176} muted size={10.5}>its own program · runs chapter 4's four steps</Txt>
          <rect x={680} y={156} width={110} height={92} rx={10} fill="var(--background)" stroke="var(--foreground)" />
          <Txt x={694} y={178} bold>Qdrant</Txt>
          <Txt x={694} y={214} bold size={20}>{at >= 3 ? k : 0}</Txt>
          <Txt x={694} y={236} muted size={10.5}>files stored</Txt>
          <line x1={652} x2={676} y1={210} y2={210} stroke="var(--foreground)" markerEnd="url(#pw-arrow)" />
        </g>
        <g style={glide(gx, gy, 900)}>
          {STEPS4.map(([name], i) => <g key={name}>
            <rect x={i * 150} y={0} width={124} height={44} rx={8} fill={at >= 3 && dotStage === i ? 'var(--foreground)' : 'var(--background)'} stroke="var(--foreground)" />
            <Txt x={i * 150 + 62} y={27} anchor="middle" bold size={12.5} style={{ fill: at >= 3 && dotStage === i ? 'var(--background)' : 'var(--foreground)' }}>{name}</Txt>
            {i < 3 && <line x1={i * 150 + 126} x2={i * 150 + 146} y1={22} y2={22} stroke="var(--foreground)" markerEnd="url(#pw-arrow)" />}
          </g>)}
        </g>
        {/* row 3: a second worker */}
        <g style={fade(at >= 4)}>
          <rect x={10} y={264} width={640} height={60} rx={10} fill="none" stroke="var(--foreground)" strokeDasharray="4 3" />
          <Txt x={24} y={290} bold>worker 2</Txt>
          <Txt x={24} y={310} muted size={11}>the same code, the same queue: read → cut → embed → store</Txt>
          <path d="M760 70 V264" stroke="var(--foreground)" fill="none" strokeDasharray="3 3" />
          <line x1={760} x2={654} y1={294} y2={294} stroke="var(--foreground)" strokeDasharray="3 3" markerEnd="url(#pw-arrow)" />
          <line x1={600} x2={760} y1={56} y2={56} stroke="var(--foreground)" strokeDasharray="3 3" />
        </g>
        <Txt x={10} y={356} muted size={11} style={fade(at >= 1)}>Same four steps as chapter 4. Only <tspan fontWeight={700}>who</tspan> runs them, and <tspan fontWeight={700}>when</tspan>, changed.</Txt>
      </svg>
    </Walk>
  );
}

// ================================================================ ① The upload that froze
const FILES = 3000, LIMIT = 60; // nginx, a common gateway, gives up after 60 s by default (proxy_read_timeout)

export function FrozenUpload() {
  const [at, setAt] = useState(0);
  const [t, setT] = useState(0);
  useEffect(() => setT([0, 0, LIMIT, LIMIT, 140][at]!), [at]);
  const end = at === 1 ? LIMIT : at === 3 ? 140 : t;
  useTicker((at === 1 || at === 3) && t < end, dt => setT(x => Math.min(end, x + dt * 12)));
  const done = Math.floor(t), again = Math.max(0, Math.floor(t - 75)); // 1 file a second; Noor uploads again 15 s after the error
  const say = [
    <>Noor presses Upload. v1 indexes all 3,000 files <b>before it answers</b>.</>,
    <>The page waits… and waits.</>,
    <>After <b>60 s</b> the web server's time limit cuts it off: <b>504 Gateway Timeout</b>. {done} files done.</>,
    <>The server doesn't know. It <b>keeps going</b>. Noor sees an error, so she uploads <b>again</b>.</>,
    <>Which files are in? Some? Some <b>twice</b>? <b>Nobody knows.</b></>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      kinds={<><Kind k="illustration" />1 file a second (the real speed depends on your machine: chapter 4's step 3 printed it). <Kind k="fact" />web servers like nginx cut a request after 60 s by default. Step 1 runs this for real.</>}>
      <svg viewBox="0 0 800 196" style={{ userSelect: 'none' }}>
        <Browser x={10} y={8} w={250} h={150}>
          <Txt x={26} y={52} bold size={13}>Upload to SimAI</Txt>
          <Txt x={26} y={74} muted>3,000 contracts · Legal</Txt>
          {at === 0 && <><rect x={26} y={92} width={80} height={26} rx={6} fill="var(--foreground)" /><Txt x={66} y={109} anchor="middle" style={{ fill: 'var(--background)' }}>Upload</Txt></>}
          {at === 1 && <><circle cx={38} cy={104} r={8} fill="none" stroke="var(--foreground)" strokeWidth={2} strokeDasharray="30 20" style={{ transformOrigin: '38px 104px', animation: 'spin 1s linear infinite' }} /><Txt x={54} y={108}>Uploading… {mmss(t)}</Txt></>}
          {at >= 2 && <><Txt x={26} y={108} bold size={14}>504 Gateway Timeout</Txt><Txt x={26} y={128} muted>Something went wrong. Try again?</Txt></>}
          {at >= 3 && <Txt x={26} y={148} muted size={10.5}>…uploading all 3,000 again</Txt>}
        </Browser>
        <line x1={260} x2={320} y1={83} y2={83} stroke="var(--foreground)" strokeDasharray={at >= 2 ? '3 4' : undefined} />
        <Box x={320} y={48} w={130} h={70} faint={at >= 2} />
        <Txt x={385} y={72} anchor="middle" bold>time limit</Txt>
        <Txt x={385} y={92} anchor="middle" muted>{at >= 2 ? 'cut off at 60 s' : `${Math.max(0, LIMIT - Math.floor(t))} s left`}</Txt>
        <Txt x={385} y={108} anchor="middle" size={18} style={fade(at >= 2)}>✗</Txt>
        <line x1={450} x2={510} y1={83} y2={83} stroke="var(--foreground)" />
        <Box x={510} y={8} w={280} h={150} />
        <Txt x={526} y={32} bold>SimAI server · v1</Txt>
        <Txt x={526} y={58}>upload 1: file <tspan fontWeight={700}>{fmt(done)}</tspan> of 3,000</Txt>
        <rect x={526} y={66} width={248} height={6} rx={3} fill="var(--muted)" /><rect x={526} y={66} width={248 * done / FILES} height={6} rx={3} fill="var(--foreground)" />
        <g style={fade(at >= 3)}>
          <Txt x={526} y={96}>upload 2: file <tspan fontWeight={700}>{fmt(again)}</tspan> of 3,000 <tspan fill="var(--muted-foreground)">(the same files)</tspan></Txt>
          <rect x={526} y={104} width={248} height={6} rx={3} fill="var(--muted)" /><rect x={526} y={104} width={248 * again / FILES} height={6} rx={3} fill="var(--foreground)" />
        </g>
        <Txt x={526} y={140} muted style={fade(at >= 2)}>{at >= 2 ? 'nobody is waiting for this answer' : ''}</Txt>
        <Txt x={10} y={186} muted>NOOR'S 3,000 FILES · each square is one file</Txt>
      </svg>
      <div style={{ position: 'relative' }}>
        <DotGrid n={FILES} cols={150} colors={['--muted', '--foreground', '--muted-foreground']} state={i => (i < again ? 2 : i < done ? 1 : 0)} />
        {at === 4 && <div className="rise" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 700, background: 'color-mix(in oklch, var(--background) 55%, transparent)' }}>which ones? nobody knows</div>}
      </div>
      <div className="chip-list" style={{ marginTop: 6 }}>{([['--foreground', 'indexed once'], ['--muted-foreground', 'indexed twice'], ['--muted', 'not yet, or never']] as const).map(([c, name]) =>
        <span key={name} className="tok" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><i style={{ width: 8, height: 8, borderRadius: 2, background: `var(${c})`, border: '1px solid var(--border-strong)' }} />{name}</span>)}</div>
    </Walk>
  );
}

// ================================================================ ③ Where the jobs wait: Redis
type RJob = { file: string; tries?: number; out?: string; err?: string };
type RState = { jobs: Record<number, RJob>; wait: number[]; active: number[]; completed: number[]; failed: number[]; lock?: number; code: [upload: string, worker: string]; restart?: boolean };
const F = { 1: 'contract-0001.html', 2: 'contract-0002.md', 3: 'contract-0042.pdf' };
const R_STATES: RState[] = [
  { jobs: {}, wait: [], active: [], completed: [], failed: [], code: ['', ''] },
  { jobs: { 1: { file: F[1] } }, wait: [1], active: [], completed: [], failed: [], code: [`queue.add('index', { file: '${F[1]}' })`, ''] },
  { jobs: { 1: { file: F[1] }, 2: { file: F[2] }, 3: { file: F[3] } }, wait: [1, 2, 3], active: [], completed: [], failed: [], code: ['queue.add(…) × 2 more', ''] },
  { jobs: { 1: { file: F[1], tries: 1 }, 2: { file: F[2] }, 3: { file: F[3] } }, wait: [2, 3], active: [1], completed: [], failed: [], lock: 1, code: ['', 'new Worker(\'index\', indexFile) → takes job 1'] },
  { jobs: { 1: { file: F[1], tries: 1, out: '{"chunks":5}' }, 2: { file: F[2] }, 3: { file: F[3] } }, wait: [2, 3], active: [], completed: [1], failed: [], code: ['', 'indexFile returned { chunks: 5 }'] },
  { jobs: { 1: { file: F[1], tries: 1, out: '{"chunks":5}' }, 2: { file: F[2], tries: 1, out: '{"chunks":6}' }, 3: { file: F[3], tries: 3, err: 'Invalid PDF structure.' } }, wait: [], active: [], completed: [1, 2], failed: [3], code: ['', 'job 3 threw, 3 tries: “Invalid PDF structure.”'] },
  { jobs: { 1: { file: F[1], tries: 1, out: '{"chunks":5}' }, 2: { file: F[2], tries: 1, out: '{"chunks":6}' }, 3: { file: F[3], tries: 3, err: 'Invalid PDF structure.' } }, wait: [], active: [], completed: [1, 2], failed: [3], code: ['restarting…', 'restarting…'], restart: true },
];
const ROWS: [key: 'wait' | 'active' | 'completed' | 'failed', y: number][] = [['wait', 62], ['active', 106], ['completed', 150], ['failed', 194]];

export function RedisKeys() {
  const [at, setAt] = useState(0);
  const st = R_STATES[at]!;
  const say = [
    <>Redis keeps named boxes, called <b>keys</b>. BullMQ keeps a queue in a few of them. Empty for now.</>,
    <>The upload adds job <b>1</b>: its details go in one box, its number goes in the <b>wait</b> list.</>,
    <>Two more jobs wait behind it.</>,
    <>A worker takes job 1: it moves from <b>wait</b> to <b>active</b>, and is <b>locked</b> to that worker. No other worker can take it.</>,
    <>Done: job 1 moves to <b>completed</b>, with what the worker returned.</>,
    <>Job 2 is done too. Job 3 is a broken PDF: after 3 tries it moves to <b>failed</b>, with the reason.</>,
    <>Restart the app: everything is still here. The queue lives in Redis, not in the app.</>,
  ];
  const where = (id: number): [number, number] | null => {
    for (const [k, y] of ROWS) { const i = st[k].indexOf(id); if (i >= 0) return [470 + i * 34, y - 15]; }
    return null;
  };
  const hashY = (id: number) => 248 + (id - 1) * 30;
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />BullMQ's real key names. Step 2 prints them from your own Redis.</>}>
      <svg viewBox="0 0 800 330" style={{ userSelect: 'none' }}>
        <Txt x={10} y={22} muted>YOUR PROGRAMS</Txt>
        {(['upload page', 'worker'] as const).map((name, i) => <g key={name} style={{ opacity: st.restart ? 0.35 : 1, transition: 'opacity .4s' }}>
          <Box x={10} y={34 + i * 110} w={232} h={86} dashed={st.restart} />
          <Txt x={24} y={58 + i * 110} bold>{name}</Txt>
          <foreignObject x={22} y={66 + i * 110} width={212} height={48}><div className="mono" style={{ fontSize: 10.5, lineHeight: 1.35, color: 'var(--foreground)' }}>{st.code[i]}</div></foreignObject>
        </g>)}
        <line x1={242} x2={286} y1={77} y2={77} stroke="var(--foreground)" style={fade(!!st.code[0] && !st.restart)} markerEnd="url(#rk-arrow)" />
        <line x1={286} x2={242} y1={187} y2={187} stroke="var(--foreground)" style={fade(!!st.code[1] && !st.restart)} markerEnd="url(#rk-arrow)" />
        <defs><marker id="rk-arrow" viewBox="0 0 8 8" refX={7} refY={4} markerWidth={7} markerHeight={7} orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="var(--foreground)" /></marker></defs>
        <rect x={290} y={6} width={504} height={318} rx={10} fill="var(--background)" stroke="var(--foreground)" />
        <Txt x={304} y={26} bold>Redis</Txt><Txt x={350} y={26} muted size={10.5}>its own program, outside the app</Txt>
        {ROWS.map(([k, y]) => <g key={k}>
          <line x1={300} x2={784} y1={y + 20} y2={y + 20} stroke="var(--border)" />
          <Txt x={304} y={y} mono size={11}>bull:index:{k}</Txt>
          {k === 'active' && st.lock && <Txt x={510} y={y} muted size={10.5}>🔒 bull:index:{st.lock}:lock · held by the worker</Txt>}
        </g>)}
        {[1, 2, 3].map(id => { const p = where(id); return <g key={id} style={{ ...glide(p?.[0] ?? 470, p?.[1] ?? 47), opacity: p ? 1 : 0 }}>
          <rect width={28} height={22} rx={5} fill={st.failed.includes(id) ? 'var(--background)' : 'var(--foreground)'} stroke="var(--foreground)" strokeDasharray={st.failed.includes(id) ? '3 2' : undefined} />
          <Txt x={14} y={15} anchor="middle" mono bold style={{ fill: st.failed.includes(id) ? 'var(--foreground)' : 'var(--background)' }}>{id}</Txt>
        </g>; })}
        {[1, 2, 3].map(id => { const j = st.jobs[id]; return <g key={id} style={fade(!!j)}>
          <Txt x={304} y={hashY(id)} mono size={10.5}>bull:index:{id}</Txt>
          {j && <Txt x={440} y={hashY(id)} mono size={10}>data={`{"file":"${j.file}"}`}</Txt>}
          {j?.tries && <Txt x={440} y={hashY(id) + 13} mono size={10} muted>tries={j.tries}{j.out ? `  returnvalue=${j.out}` : ''}{j.err ? `  failedReason="${j.err}"` : ''}</Txt>}
        </g>; })}
        <Txt x={304} y={230} muted size={9.5} style={fade(Object.keys(st.jobs).length > 0)}>EACH JOB'S DETAILS</Txt>
      </svg>
    </Walk>
  );
}

// ================================================================ ④ More workers, up to a point
const perSecond = (w: number) => Math.min(w / (RULES.read + RULES.embed), RULES.slots / RULES.embed);
const KNEE = Math.ceil(RULES.slots * (RULES.read + RULES.embed) / RULES.embed); // 5

export function Workers() {
  const [w, setW] = useState(1);
  const { line } = useLine(() => new Line({ n: 20000, workers: w }), true, 1);
  useEffect(() => { line.setWorkers(w); }, [w]); // eslint-disable-line react-hooks/exhaustive-deps
  const rate = perSecond(w), minutes = FILES / rate / 60, busy = rate * RULES.embed / RULES.slots;
  const live = line.workers.filter(x => x.phase !== 'dead');
  const lanes = live.slice(0, 12), waitingSlot = live.filter(x => x.phase === 'slot').length;
  const LANE = 17, top = 84, H = top + 12 * LANE;
  const label = (x: Worker) => ({ idle: 'next…', read: 'reading', slot: 'waiting for a slot', embed: 'embedding', dead: '' })[x.phase];
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 14 }}>
        <div className="stats">
          <div><span>workers</span><b className="num">{w}</b></div>
          <div><span>files per second</span><b className="num">{rate.toFixed(1)}</b></div>
          <div><span>3,000 files take</span><b className="num">{minutes.toFixed(0)} min</b></div>
          <div><span>embedder busy</span><b className="num">{Math.round(busy * 100)}%</b></div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
          <svg viewBox={`0 0 400 ${H}`} style={{ userSelect: 'none' }}>
            <rect x={0.5} y={0.5} width={399} height={62} rx={8} fill="var(--background)" stroke="var(--foreground)" />
            <Txt x={12} y={20} bold>embedding model</Txt><Txt x={124} y={20} muted size={10.5}>works on {RULES.slots} files at once</Txt>
            {Array.from({ length: RULES.slots }, (_, i) => <rect key={i} x={12 + i * 40} y={30} width={34} height={22} rx={5} fill={i < line.busy ? 'var(--foreground)' : 'var(--muted)'} />)}
            <Txt x={184} y={46} muted size={10.5}>{waitingSlot ? `${waitingSlot} worker${waitingSlot > 1 ? 's' : ''} waiting for a slot` : 'no one waiting'}</Txt>
            <Txt x={0} y={top - 8} muted size={10.5}>WORKERS · live</Txt>
            {lanes.map((x, i) => {
              const y = top + i * LANE, prog = x.phase === 'read' ? 1 - x.t / RULES.read : x.phase === 'embed' ? 1 - x.t / RULES.embed : 0;
              return <g key={x.n}>
                <Txt x={0} y={y + 11} size={10.5}>worker {x.n}</Txt>
                <rect x={62} y={y + 2} width={200} height={11} rx={3} fill="none" stroke="var(--border-strong)" strokeDasharray={x.phase === 'slot' ? '3 3' : undefined} />
                <rect x={62} y={y + 2} width={200 * prog} height={11} rx={3} fill="var(--foreground)" opacity={x.phase === 'read' ? 0.4 : 0.85} />
                <Txt x={270} y={y + 11} size={10} muted={x.phase !== 'embed'}>{label(x)}</Txt>
              </g>;
            })}
          </svg>
          <div style={{ display: 'grid', gap: 3 }}>
            <div className="muted" style={{ fontSize: 11, marginBottom: 2 }}>TIME FOR 3,000 FILES · click a row</div>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(k => {
              const m = FILES / perSecond(k) / 60, on = k === w;
              return <div key={k} onClick={() => setW(k)} title={`${k} worker${k > 1 ? 's' : ''}: ${m.toFixed(0)} min, ${perSecond(k).toFixed(1)} files/s`}
                style={{ display: 'grid', gridTemplateColumns: '64px 1fr 48px', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 11, height: 14 }}>
                <span className={on ? '' : 'muted'}>{k} worker{k > 1 ? 's' : ''}</span>
                <div style={{ height: 8, borderRadius: '0 4px 4px 0', background: 'var(--foreground)', opacity: on ? 0.9 : 0.25, width: `${(m / 50) * 100}%` }} />
                <span className="mono">{on || k === 1 || k === KNEE ? `${m.toFixed(0)} min` : ''}</span>
              </div>;
            })}
          </div>
        </div>
      </div>
      <div className="ctrl"><Range label="workers" value={w} min={1} max={12} onChange={setW} /></div>
      <div className="cap"><Kind k="simulated" />reading 0.2 s, embedding 0.8 s, the model works on 4 files at once. <Kind k="computed" />the times, from those rules. Step 4 measures the same on Redis.</div>
    </div>
  );
}

// ================================================================ ⑤ When a file fails
type Span = { row: number; from: number; to: number; kind: 'ok' | 'fail' | 'wait' };
const R_FILES = Array.from({ length: 8 }, (_, i) => `contract-${String(39 + i).padStart(4, '0')}${['.md', '.md', '.html', '.pdf', '.md', '.md', '.html', '.md'][i]}`);
const BROKEN_ROW = 3, FLAKY_ROW = 5, WORK = 1, FAIL_AFTER = 0.3;

/** v1: one loop, stops at the first error. */
function scheduleLoop(): { segs: Span[]; never: number[] } {
  const segs: Span[] = []; let t = 0;
  for (let r = 0; r < R_FILES.length; r++) {
    if (r === BROKEN_ROW) { segs.push({ row: r, from: t, to: t + FAIL_AFTER, kind: 'fail' }); return { segs, never: R_FILES.map((_, i) => i).filter(i => i > r) }; }
    segs.push({ row: r, from: t, to: t + WORK, kind: 'ok' }); t += WORK;
  }
  return { segs, never: [] };
}
/** The queue: 2 workers, oldest ready job first; a failed try waits 1 s, then 2 s, before it's ready again. */
function scheduleQueue(tries: number): { segs: Span[]; failed: number[] } {
  const segs: Span[] = [], failed: number[] = [], ready = R_FILES.map(() => 0), made = R_FILES.map(() => 0), free = [0, 0];
  const pending = new Set(R_FILES.map((_, i) => i));
  while (pending.size) {
    const w = free[0]! <= free[1]! ? 0 : 1;
    const next = [...pending].sort((a, b) => Math.max(ready[a]!, free[w]!) - Math.max(ready[b]!, free[w]!) || a - b)[0]!;
    const start = Math.max(free[w]!, ready[next]!);
    const fails = next === BROKEN_ROW || (next === FLAKY_ROW && made[next] === 0);
    const end = start + (fails ? FAIL_AFTER : WORK);
    segs.push({ row: next, from: start, to: end, kind: fails ? 'fail' : 'ok' });
    free[w] = end; made[next]!++;
    if (!fails) pending.delete(next);
    else if (made[next]! >= tries) { pending.delete(next); failed.push(next); }
    else { ready[next] = end + 2 ** (made[next]! - 1); segs.push({ row: next, from: end, to: ready[next]!, kind: 'wait' }); }
  }
  return { segs, failed };
}

export function Retries() {
  const [at, setAt] = useState(0);
  const [tries, setTries] = useState(3);
  const [cursor, setCursor] = useState(0);
  useEffect(() => setCursor(0), [at, tries]);
  const loop = useMemo(scheduleLoop, []), queue = useMemo(() => scheduleQueue(tries), [tries]);
  const v1 = at === 0, segs = v1 ? loop.segs : queue.segs;
  const endT = Math.max(...segs.map(s => s.to)) + 0.3;
  useTicker(cursor < endT, dt => setCursor(c => Math.min(endT, c + dt * 3)));
  const lit = (row: number) => at <= 1 || (at === 2 && row === FLAKY_ROW) || (at === 3 && row === BROKEN_ROW);
  const say = [
    <>v1 is one loop. contract-0042 is broken, the loop <b>stops</b>, and 4 files are <b>never tried</b>.</>,
    <>With a queue, every file is its <b>own job</b>. One bad file can't stop the rest.</>,
    <>contract-0044: the embedder was busy. Wait <b>1 s</b>, try again: done.</>,
    <>contract-0042 fails every time. After {tries} tries it goes to the <b>failed list</b>, with the reason.</>,
  ];
  const span = Math.max(6, Math.ceil(endT)), every = span > 14 ? 2 : 1;
  const X0 = 150, PX = 640 / span, ROW = 24, TOP = 24, x = (t: number) => X0 + t * PX;
  const failedRows = v1 ? [BROKEN_ROW] : queue.failed;
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={!v1 && <Range label="tries before giving up" value={tries} min={1} max={5} onChange={setTries} />}
      kinds={<><Kind k="simulated" />1 s per file, 0.3 s to fail; waits of 1 s, 2 s, 4 s… <Kind k="computed" />who runs when, from those rules. Step 6 runs this on Redis, with the real broken PDF.</>}>
      <svg viewBox={`0 0 800 ${TOP + R_FILES.length * ROW + 64}`} style={{ userSelect: 'none' }}>
        <Txt x={0} y={14} muted>{v1 ? 'v1 · ONE LOOP' : 'THE QUEUE · 2 WORKERS'}</Txt>
        {Array.from({ length: Math.floor(span / every) + 1 }, (_, k) => k * every).map(s => <g key={s}><line x1={x(s)} x2={x(s)} y1={TOP} y2={TOP + R_FILES.length * ROW} stroke="var(--border)" /><Txt x={x(s)} y={TOP + R_FILES.length * ROW + 14} anchor="middle" muted size={9.5}>{s} s</Txt></g>)}
        {R_FILES.map((f, r) => <Txt key={f} x={0} y={TOP + r * ROW + 15} size={11} mono muted={!lit(r)}>{f}</Txt>)}
        {segs.filter(s => s.from < cursor).map((s, i) => {
          const y = TOP + s.row * ROW + 5, w = (Math.min(s.to, cursor) - s.from) * PX, op = lit(s.row) ? 1 : 0.3;
          if (s.kind === 'wait') return <line key={i} x1={x(s.from)} x2={x(s.from) + w} y1={y + 7} y2={y + 7} stroke="var(--foreground)" strokeDasharray="2 3" opacity={op} />;
          return <g key={i} opacity={op}>
            <rect x={x(s.from)} y={y} width={Math.max(0, w - 1)} height={14} rx={3} fill={s.kind === 'ok' ? 'var(--foreground)' : 'var(--background)'} stroke="var(--foreground)" />
            {s.kind === 'fail' && s.to <= cursor && <Txt x={x(s.to) + 3} y={y + 11} bold size={11}>✗</Txt>}
          </g>;
        })}
        {v1 && cursor > 3.3 && loop.never.map(r => <Txt key={r} x={x(3.6)} y={TOP + r * ROW + 15} muted size={10.5}>never tried</Txt>)}
        {segs.filter(s => s.kind === 'wait' && s.from < cursor && lit(s.row) && at >= 2).map((s, i) => <Txt key={`w${i}`} x={(x(s.from) + x(s.to)) / 2} y={TOP + s.row * ROW + 16} anchor="middle" size={9.5} muted style={{ stroke: 'var(--background)', strokeWidth: 4, paintOrder: 'stroke' }}>wait {Math.round(s.to - s.from)} s</Txt>)}
        <g style={fade(cursor >= endT - 0.05)}>
          <Txt x={0} y={TOP + R_FILES.length * ROW + 40} bold>{v1 ? `Stopped. ${loop.never.length} files never tried.` : `${R_FILES.length - failedRows.length} of ${R_FILES.length} done.`}</Txt>
          {!v1 && <Txt x={0} y={TOP + R_FILES.length * ROW + 58} size={11}>failed list: {failedRows.map(r => `${R_FILES[r]} · ${r === BROKEN_ROW ? '“Invalid PDF structure.”' : '“embedder busy (503)”'} · ${tries} ${tries > 1 ? 'tries' : 'try'}`).join('   ')}</Txt>}
        </g>
      </svg>
    </Walk>
  );
}

// ================================================================ ⑥ When a worker crashes
export function Crash() {
  const [at, setAt] = useState(0);
  const [clock, setClock] = useState(0);
  useEffect(() => setClock(0), [at]);
  useTicker(true, dt => setClock(c => c + dt));
  const dead = at >= 1, drain = at === 1 ? Math.max(0, 1 - clock / 4) : at >= 2 ? 0 : 1;
  const renew = (phase: number) => 1 - ((clock + phase) % 1.5) / 1.5 * 0.35; // drops a little, then is renewed
  const say = [
    <>Each worker holds its job with a <b>lock</b>, and keeps renewing it: “still working on it”.</>,
    <>Worker A crashes. Job 5 is stuck in <b>active</b>, and nobody renews its lock. It runs out after <b>30 s</b>.</>,
    <>Lock gone: BullMQ puts job 5 <b>back in the queue</b>, first in line.</>,
    <>Worker B takes it and indexes contract-0005 <b>again</b>.</>,
    <>Done twice, stored once: the same bytes always get the <b>same chunk ids</b>, so the second store overwrites the first.</>,
  ];
  // Where job 5 is: with A, in active (orphaned), in wait (first), or with B.
  const p5: [number, number] = at === 0 ? [28, 62] : at === 1 ? [372, 66] : at === 2 ? [372, 156] : [28, 172];
  const p6: [number, number] = at <= 2 ? [28, 172] : [-60, 172];
  const Ring = ({ cx, cy, f, label }: { cx: number; cy: number; f: number; label: string }) => <g>
    <circle cx={cx} cy={cy} r={13} fill="none" stroke="var(--muted)" strokeWidth={3.5} />
    <circle cx={cx} cy={cy} r={13} fill="none" stroke="var(--foreground)" strokeWidth={3.5} strokeDasharray={`${f * 81.7} 82`} transform={`rotate(-90 ${cx} ${cy})`} />
    <Txt x={cx + 22} y={cy + 4} size={10.5} muted>{label}</Txt>
  </g>;
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />BullMQ's lock lasts 30 s by default. <Kind k="illustration" />the time here is sped up. Step 7 kills a real worker program and counts.</>}>
      <svg viewBox="0 0 800 240" style={{ userSelect: 'none' }}>
        {(['A', 'B'] as const).map((n, i) => <g key={n}>
          <Box x={10} y={34 + i * 110} w={250} h={90} dashed={n === 'A' && dead} faint={n === 'A' && dead} />
          <Txt x={24} y={56 + i * 110} bold>worker {n}</Txt>
          {n === 'A' && dead && <Txt x={238} y={62} anchor="end" size={22}>💥</Txt>}
          {n === 'A' && !dead && <Ring cx={200} cy={86} f={renew(0)} label="" />}
          {n === 'B' && <Ring cx={200} cy={196} f={renew(0.7)} label="" />}
        </g>)}
        <Txt x={10} y={22} muted>WORKERS</Txt>
        <Txt x={160} y={22} muted size={10.5}>ring = the lock</Txt>
        <rect x={300} y={10} width={240} height={220} rx={10} fill="var(--background)" stroke="var(--foreground)" />
        <Txt x={314} y={32} bold>Redis</Txt>
        <Txt x={314} y={60} mono size={10.5}>active</Txt><line x1={310} x2={530} y1={104} y2={104} stroke="var(--border)" />
        <Txt x={314} y={150} mono size={10.5}>wait</Txt>
        {at === 1 && <Ring cx={470} cy={78} f={drain} label={`${Math.ceil(drain * 30)} s`} />}
        {at === 2 && <Txt x={420} y={84} size={10.5} muted>lock ran out → back</Txt>}
        {/* the ids in “active”: the jobs the workers hold */}
        {([[5, at === 0 || at === 3], [6, at <= 2]] as const).map(([id, on], i) => <g key={`a${id}`} style={{ ...glide(372 + i * 34, 66), ...fade(on) }}>
          <rect width={28} height={22} rx={5} fill="none" stroke="var(--foreground)" /><Txt x={14} y={15} anchor="middle" mono bold>{id}</Txt>
        </g>)}
        {[7, 8, 9].map((id, i) => <g key={id} style={glide(at === 2 ? 410 + i * 34 : 372 + i * 34, 156)}>
          <rect width={28} height={22} rx={5} fill="var(--foreground)" /><Txt x={14} y={15} anchor="middle" mono bold style={{ fill: 'var(--background)' }}>{id}</Txt>
        </g>)}
        {([[5, p5], [6, p6]] as const).map(([id, [x, y]]) => <g key={id} style={{ ...glide(x, y), opacity: x < 0 || (id === 5 && at === 4) ? 0 : 1 }}>
          <rect width={id === 5 && (at === 1 || at === 2) ? 28 : 140} height={22} rx={5} fill="var(--foreground)" style={{ transition: 'width .5s' }} />
          <Txt x={id === 5 && (at === 1 || at === 2) ? 14 : 10} y={15} anchor={id === 5 && (at === 1 || at === 2) ? 'middle' : undefined} mono bold size={id === 5 && (at === 1 || at === 2) ? 11.5 : 10} style={{ fill: 'var(--background)' }}>
            {id === 5 && (at === 1 || at === 2) ? '5' : `${id} · contract-000${id}`}
          </Txt>
        </g>)}
        <rect x={580} y={10} width={210} height={220} rx={10} fill="var(--background)" stroke="var(--foreground)" style={fade(at >= 3)} />
        <g style={fade(at >= 3)}>
          <Txt x={594} y={32} bold>Qdrant</Txt>
          <Txt x={594} y={60} size={11}>contract-0005</Txt>
          {Array.from({ length: 5 }, (_, i) => <rect key={i} x={594 + i * 20} y={70} width={14} height={14} rx={3} fill="var(--foreground)" />)}
          <Txt x={594} y={104} muted size={10.5}>{at >= 4 ? '5 chunks, not 10' : 'being stored…'}</Txt>
          <g style={fade(at >= 4)}>
            <Txt x={594} y={140} size={11}>started: <tspan fontWeight={700}>2 times</tspan></Txt>
            <Txt x={594} y={160} size={11}>stored: <tspan fontWeight={700}>once</tspan></Txt>
            <Txt x={594} y={192} muted size={10}>same bytes → same chunk ids:</Txt>
            <Txt x={594} y={206} muted size={10}>the second store overwrites</Txt>
          </g>
        </g>
      </svg>
    </Walk>
  );
}

// ================================================================ A day of files
// What arrives at SimAI on one day, and what chapter 4's code does with each. Every “chapter 4” answer follows from its
// code: one loop in the upload request (stops at the first error), skip a file whose name and bytes are stored,
// otherwise delete the file's chunks and store the new ones, and nothing at all for a deleted file.
const DAY: [time: string, what: string, today: string, ok: boolean][] = [
  ['09:00', 'Noor uploads 3,000 contracts', 'the page gives up after a minute', false],
  ['', '… one of them is a broken PDF', 'the loop stops there: the files after it never go in', false],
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
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />the fingerprints and chunk counts from step 5's run, which does exactly this on Redis and Qdrant.</>}>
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
  const [speed, setSpeed] = useState<'10' | '30' | '60'>('30');
  const [running, setRunning] = useState(false);
  const again = useRef(false); // the second upload of the same 3,000 files
  const make = () => new Line({ n: FILES, workers, broken: NOOR_BROKEN, flaky: again.current ? undefined : flaky, copies: NOOR_COPIES, again: again.current });
  const { line, reset, redraw } = useLine(make, running, Number(speed));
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
        <span className="lbl">speed <Seg value={speed} options={[['10', '×10'], ['30', '×30'], ['60', '×60']]} onChange={setSpeed} /></span>
        <button className="btn ghost sm" onClick={() => { setRunning(false); restart(false); }} disabled={!started}>Reset</button>
      </div>
      <div className="cap"><Kind k="simulated" />the rules of “More workers”; Noor's real 3 broken PDFs and 30 copies; 1 file in 100 busy on its first try. Sped up. Step 8 runs it for real.</div>
    </div>
  );
}
