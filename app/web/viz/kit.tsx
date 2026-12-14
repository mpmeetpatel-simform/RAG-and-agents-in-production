// Small pieces every lesson visual shares: a figure (stage + controls + caption), a slider, a segmented switch, Run.
import { ChevronDown, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** A lesson visual. `behind` goes under the caption: usually <Calls />, what really happened. */
export function Figure({ children, controls, caption, behind }: { children: ReactNode; controls?: ReactNode; caption?: ReactNode; behind?: ReactNode }) {
  return (
    <div className="figure">
      <div className="stage">{children}</div>
      {controls && <div className="ctrl">{controls}</div>}
      {caption && <div className="cap">{caption}</div>}
      {behind}
    </div>
  );
}

/** Says what kind of numbers a visual shows (STORY.md, rule 2): worked out live, a published fact, a hand-picked toy, or a stand-in for a model. */
const KINDS = {
  computed: ['Computed', 'Worked out live in your browser, by the same code the step files run.'],
  illustration: ['Illustration', 'Toy numbers picked by hand to show the idea. The maths applied to them is real.'],
  fact: ['Fact', 'A published number, with its source.'],
  simulated: ['Simulated', 'A stand-in for a real model, with fixed rules you can read. It behaves the way the lesson says a real model does.'],
} as const;
export const Kind = ({ k }: { k: keyof typeof KINDS }) => <span className="kind" title={KINDS[k][1]}>{KINDS[k][0]}</span>;

/**
 * A visual that explains itself: a narration line on top that walks through it one step at a time (‹ ›, or click a dot),
 * the drawing under it, and free-play controls under that. `say[at]` is what the drawing shows at step `at`.
 * `kinds` goes at the bottom: which numbers are computed, facts or illustrations.
 */
export function Walk({ say, at, onAt, children, controls, kinds }: {
  say: ReactNode[]; at: number; onAt: (i: number) => void; children: ReactNode; controls?: ReactNode; kinds?: ReactNode;
}) {
  const last = at >= say.length - 1;
  return (
    <div className="figure walk">
      <div className="narr">
        <span className="dots">{say.map((_, i) => <button key={i} className={i === at ? 'on' : i < at ? 'past' : ''} onClick={() => onAt(i)} title={`Step ${i + 1}`} />)}</span>
        <div className="say" key={at}>{say[at]}</div>
        <span className="nav">
          <button className="btn ghost sm" onClick={() => onAt(at - 1)} disabled={at === 0} title="Back"><ChevronLeft /></button>
          <span className="mono muted">{at + 1}/{say.length}</span>
          <button className={`btn ${last ? 'ghost' : 'default'} sm`} onClick={() => onAt(last ? 0 : at + 1)} title={last ? 'From the start' : 'Next'}>{last ? <RotateCcw /> : <>Next<ChevronRight /></>}</button>
        </span>
      </div>
      <div className="stage">{children}</div>
      {controls && <div className="ctrl">{controls}</div>}
      {kinds && <div className="cap">{kinds}</div>}
    </div>
  );
}

export function Range({ label, value, min, max, step = 1, onChange, show }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; show?: (v: number) => ReactNode;
}) {
  return (
    <label className="lbl">{label}
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} />
      <b>{show ? show(value) : value}</b>
    </label>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="seg">{options.map(([v, name]) => <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{name}</button>)}</div>;
}

export const Bar = ({ value, dim }: { value: number; dim?: boolean }) =>
  <div className={`bar ${dim ? 'dim' : ''}`}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></div>;

/** POST JSON to the app's API; throws the server's error message. */
export const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; });

/** POST, then hand over the JSON objects the server writes, one per line, as they arrive. */
export async function postLines<T>(url: string, body: unknown, signal: AbortSignal, onLines: (got: T[]) => void) {
  const res = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const lines = (rest + value).split('\n');
    rest = lines.pop()!;
    const got = lines.filter(Boolean).map(l => JSON.parse(l) as T);
    if (got.length) onLines(got);
  }
}

/** A chat bubble: the person on the right, SimAI (`bot`) on the left. */
export const Bubble = ({ children, bot }: { children: ReactNode; bot?: boolean }) =>
  <div className="doc rise" style={{ fontSize: 13.5, padding: '7px 12px', justifySelf: bot ? 'start' : 'end', maxWidth: '90%', ...(bot ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;
export const Label = ({ children }: { children: ReactNode }) => <span className="tag" style={{ justifySelf: 'start' }}>{children}</span>;

/** POST to the app's API, debounced; for visuals that use the real models. */
export function useApi<T>(path: string, body: unknown, delay = 300): { data: T | null; error: string | null; loading: boolean } {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const key = JSON.stringify(body);
  useEffect(() => {
    if (body === null) { setState({ data: null, error: null, loading: false }); return; } // null = don't ask yet
    setState(s => ({ ...s, loading: true }));
    const t = setTimeout(() => fetch(path, { method: 'POST', body: key }).then(r => r.json()).then(
      d => setState(d.error ? { data: null, error: d.error, loading: false } : { data: d, error: null, loading: false }),
      e => setState({ data: null, error: String(e), loading: false })), delay);
    return () => clearTimeout(t);
  }, [path, key]);
  return state;
}

/** A clock for simulations: calls `tick(dt seconds)` about 30 times a second while `running`. */
export function useTicker(running: boolean, tick: (dt: number) => void) {
  const fn = useRef(tick);
  fn.current = tick;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = setInterval(() => { const now = performance.now(); fn.current(Math.min(0.25, (now - last) / 1000)); last = now; }, 33);
    return () => clearInterval(id);
  }, [running]);
}

/** Drag handles inside an SVG: `handle(id)` goes on each draggable element; `onMove(id, x, y)` gets viewBox coordinates. */
export function useDrag(onMove: (id: string, x: number, y: number) => void) {
  const svg = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const stop = () => setActive(null);
  return {
    svg,
    svgProps: {
      ref: svg, style: { touchAction: 'none' as const }, onPointerUp: stop, onPointerLeave: stop,
      onPointerMove: (e: React.PointerEvent) => {
        if (!active || !svg.current) return;
        const pt = svg.current.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        const p = pt.matrixTransform(svg.current.getScreenCTM()!.inverse());
        onMove(active, p.x, p.y);
      },
    },
    handle: (id: string) => ({ className: 'drag', onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); setActive(id); } }),
  };
}

/** "Title › Title › Heading" → "Title › Heading" (headings repeat the title in our data). */
export const shortLabel = (label: string) => [...new Set(label.split(' › '))].join(' › ');

/** A visual whose service is down. Plain words first; the raw error stays as a small detail. */
export const ErrorNote = ({ error, what }: { error: string; what: string }) => {
  const down = /ECONNREFUSED|Unable to connect|fetch failed|Failed to fetch/i.test(error);
  return <p className="muted" style={{ margin: 0 }}>
    This visual needs the {what}, which {down ? "isn't running" : "returned an error"}. Open <b>Setup</b> and press <b>Start</b>. If Start says the model file is missing, download that model in LM Studio first, then press Start again.
    <span className="mono" style={{ display: 'block', fontSize: 11, marginTop: 6 }}>{error.split('\n')[0]}</span>
  </p>;
};

/**
 * Run first, reveal after. Before Run nothing is answered; then each stage lights up in turn (`at` = the stage running),
 * and `done` is when the result may show. `ms` is how long each stage stays lit (one number, or one per stage).
 * `ready` holds stage `wait` (the last one, unless given; or several) until live data has arrived.
 */
export function useRun(stages: number, ms: number | number[] = 900, ready: boolean | ((at: number) => boolean) = true, wait: number | number[] = stages - 1) {
  const [at, setAt] = useState(-1);
  const [paused, setPaused] = useState(false);
  const ok = typeof ready === 'function' ? ready(at) : ready;
  const blocked = (a: number) => [wait].flat().includes(a) && !ok; // waiting for real data before this stage can pass
  useEffect(() => {
    if (paused || at < 0 || at >= stages || blocked(at)) return;
    const t = setTimeout(() => setAt(at + 1), Array.isArray(ms) ? (ms[at] ?? 900) : ms);
    return () => clearTimeout(t);
  }, [at, stages, ok, paused]);
  return {
    at, paused, stages, idle: at < 0, running: at >= 0 && at < stages, done: at >= stages,
    run: () => { setPaused(false); setAt(0); },
    reset: () => { setPaused(false); setAt(-1); },
    pause: () => setPaused(p => !p),
    /** One stage forward or back, by hand; stepping pauses the autoplay. */
    next: () => { setPaused(true); setAt(a => (a >= 0 && a < stages && !blocked(a) ? a + 1 : a)); },
    back: () => { setPaused(true); setAt(a => (a > 0 ? Math.min(a, stages) - 1 : a)); },
    /** The visual itself says this stage is over (an animation finished): move on and keep playing. */
    advance: () => setAt(a => (a >= 0 && a < stages ? a + 1 : a)),
  };
}

/** Run, then Pause / Continue and one stage back or forward, so a class can go through it at its own pace. */
type RunState = { at: number; idle: boolean; running: boolean; done: boolean; run: () => void; paused?: boolean; stages?: number; pause?: () => void; next?: () => void; back?: () => void };
export function RunBar({ stages, run, label = 'Run', disabled }: { stages: string[]; run: RunState; label?: string; disabled?: boolean }) {
  const total = run.stages ?? stages.length, step = run.idle ? 0 : Math.min(run.at, total - 1) + 1;
  const canStep = !!run.pause; // a run that follows live data can't be paused or stepped
  return (
    <div className="runbar">
      {run.idle || run.done || !canStep
        ? <button className="btn default sm" onClick={run.run} disabled={disabled || run.running}>{run.done ? <RotateCcw /> : <Play />}{run.done ? 'Run again' : label}</button>
        : <button className="btn default sm" onClick={run.pause}>{run.paused ? <><Play />Continue</> : <><Pause />Pause</>}</button>}
      {canStep && <>
        <button className="btn ghost sm" onClick={run.back} disabled={run.at <= 0} title="One step back"><ChevronLeft /></button>
        <button className="btn ghost sm" onClick={run.idle ? () => { run.run(); run.pause!(); } : run.next} disabled={run.done || (run.idle && disabled)} title={run.idle ? 'Start, one step at a time' : 'One step forward'}><ChevronRight /></button>
        <span className="mono muted" style={{ fontSize: 11.5 }}>{step}/{total}</span>
      </>}
      <div className="stages">{stages.map((s, i) => <span key={s} className={`stage-chip ${i === run.at ? 'now' : i < run.at ? 'past' : ''}`}>{i + 1}. {s}</span>)}</div>
    </div>
  );
}

/** A vector at a glance: one bar per pixel (the biggest number in it), then the first 3 numbers and how many there are. */
export function VectorStrip({ values }: { values: number[] }) {
  const W = 160, H = 24, per = Math.ceil(values.length / W);
  const max = Math.max(...values.map(Math.abs)) || 1;
  let d = '';
  for (let x = 0; x * per < values.length; x++) {
    const slice = values.slice(x * per, x * per + per);
    const v = slice.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0); // the biggest number in this pixel
    d += `M${x + 0.5} ${H / 2}V${H / 2 - (v / max) * (H / 2)}`;
  }
  return (
    <span className="vec" title={`${values.length.toLocaleString('en')} numbers: ${values.slice(0, 8).join(', ')} …`}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}><path d={d} stroke="currentColor" strokeWidth="1" /></svg>
      <span className="mono muted">{values.slice(0, 3).map(x => x.toFixed(3)).join(', ')} … {values.length.toLocaleString('en')} numbers</span>
    </span>
  );
}

// ------------------------------------------------------------------ the Playground's layout: one page reads top to bottom

/** What the page is, in one line. */
export const Intro = ({ title, children }: { title: ReactNode; children: ReactNode }) =>
  <div className="pg-intro"><b>{title}</b><span className="muted">{children}</span></div>;

/** One labelled row of controls. Every row's label sits in the same column. */
export const Field = ({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) =>
  <div className="pg-field"><span className="pg-label">{label}</span><div className="pg-value">{children}{hint && <div className="pg-hint">{hint}</div>}</div></div>;

/** Questions to try: a short name on the button, the whole question on hover. Clicking puts it in the box; Ask runs it. */
export function Tries({ items, current, onPick, disabled }: { items: [string, string][]; current: string; onPick: (q: string) => void; disabled?: boolean }) {
  return <div className="pg-tries"><span className="muted">Try</span>{items.map(([name, q]) =>
    <button key={q} type="button" title={q} disabled={disabled} className={`btn outline xs ${q === current ? 'on' : ''}`} onClick={() => onPick(q)}>{name}</button>)}</div>;
}

/** What to do first, numbered, shown where the results will go. */
export const TryThis = ({ steps }: { steps: ReactNode[] }) =>
  <div className="pg-trythis"><b>Try this</b><ol>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>;

/** Settings most people never touch, folded away. */
export function More({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="pg-more">
    <button className="btn ghost xs" onClick={() => setOpen(!open)}>{open ? <ChevronDown /> : <ChevronRight />}More settings</button>
    {open && <div className="pg-more-body">{children}</div>}
  </div>;
}
