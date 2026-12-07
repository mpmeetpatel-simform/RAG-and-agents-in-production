// RAG Lab UI. One running story: features appear only when the module that introduces them is reached.
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Code, Eye, EyeOff, Files, Folder,
  Layers, LoaderCircle, Map as MapIcon, MessageSquare, PanelRight, Play, Plug, Presentation, RotateCcw, SunMoon, Target, X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Chat, Documents, useChat, type Hit } from './chat.tsx';
import { pad, TRY, UNLOCK, type Feature } from './features.ts';
import { Setup } from './setup.tsx';
import { CodeView, DbView, QueueView, type DbSnap, type QueueSnap } from './workbench.tsx';
import { highlight, langOf } from './highlight.ts';
import { beatsOf, Viz, type Beat } from './viz/index.tsx';

// ---------- Types (same shape as app/course.ts) ----------
export type Step = { file: string; title: string; why: string; kind: 'run' | 'read'; input?: { label: string; value: string }; manual?: string; uses: ('db' | 'queue')[] };
export type Module = {
  n: number; folder: string; phase: number; title: string; lede: string; intro: string;
  parts: { title: string; html: string }[]; next: string | null; steps: Step[];
};
type Phase = { n: number; name: string; desc: string };
type Course = { phases: Phase[]; modules: Module[] };
type Page = { n: number; view: View };
type View = 'map' | 'learn' | 'steps' | 'try' | 'results' | 'playground' | 'documents' | 'setup';
type Panel = { kind: 'info' } | { kind: 'source'; hit: Hit; n: number } | { kind: 'code'; file: string; text: string };
type Output = { text: string; running: boolean; code?: number | null };

function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => { try { return JSON.parse(localStorage.getItem(`rag-lab:${key}`) ?? 'null') ?? initial; } catch { return initial; } });
  useEffect(() => localStorage.setItem(`rag-lab:${key}`, JSON.stringify(value)), [key, value]);
  return [value, setValue] as const;
}

function App() {
  const [course, setCourse] = useState<Course | null>(null);
  const [progress, setProgress] = useStored('chapter-progress', 0); // furthest chapter reached
  const [current, setCurrent] = useStored('chapter-current', 0);  // chapter on screen
  const [done, setDone] = useStored<Record<string, number>>('chapter-done', {}); // steps finished per chapter
  const [teacher, setTeacher] = useStored('teacher', false);      // teacher view: whole course visible
  const [theme, setTheme] = useStored('theme', 'dark');
  const [view, setView] = useState<View>('learn');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [fromEnd, setFromEnd] = useState(false); // Back in the slides lands on the previous page's last slide
  const [outputs, setOutputs] = useState<Record<string, Output>>({});
  const chat = useChat();

  const load = () => fetch('/api/course').then(r => r.json()).then(setCourse);
  useEffect(() => { load(); }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  // P opens the slides (the title of the Present button says so). Not while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey && !(e.target as HTMLElement).closest?.('input,textarea,select')) { setFromEnd(false); setPresenting(true); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Opening a module's Try it starts it clean: empty chat, composer at that module's defaults.
  const started = useRef<number>(-1);
  useEffect(() => {
    if (view === 'try' && started.current !== current && TRY[current]) { started.current = current; chat.startModule(TRY[current]!.defaults); }
  }, [view, current]);

  if (!course) return <div className="empty">Loading…</div>;
  const mods = course.modules;
  const mod = mods[current] ?? mods[0]!;
  const level = Math.max(progress, current);
  const has = (f: Feature) => level >= UNLOCK[f];
  const hasHere = (f: Feature) => current >= UNLOCK[f]; // a module's Try it shows only what is built by that module
  const visible = (n: number) => teacher || n <= progress;
  const hasTry = (n: number) => n >= UNLOCK.playground;

  const open = (n: number, v: View = 'learn') => { setCurrent(n); setView(v); setPanel(null); load(); };
  const show = (v: View) => setView(v === 'try' && !hasTry(current) ? 'learn' : v);

  const tabsOf = (n: number) => {
    const t: [View, string][] = [['learn', 'Learn'], ['steps', 'Steps']];
    if (hasTry(n)) t.push(['try', 'Try it']);
    if (n >= UNLOCK.results) t.push(['results', 'Results']);
    return t;
  };
  const tabs = tabsOf(current);
  const inModule = ['learn', 'steps', 'try', 'results'].includes(view);

  // The whole course as one path: for each module, learn → steps → try it (→ results, at the end).
  // Prev/Next walk this path from anywhere; nothing has to be finished first.
  const path: Page[] = mods.flatMap(m => tabsOf(m.n).map(([v]) => ({ n: m.n, view: v })));
  const here = path.findIndex(pg => inModule && pg.n === current && pg.view === view);
  const prevPage = here > 0 ? path[here - 1] : undefined, nextPage = here >= 0 ? path[here + 1] : undefined;
  const goTo = (pg: Page) => {
    if (pg.n > progress) setProgress(pg.n); // skipping ahead opens it in the sidebar
    open(pg.n, pg.view);
  };
  const label = (pg: Page, long = false) => pg.view === 'learn' ? (long ? `${pad(pg.n)} · ${mods[pg.n]!.title}` : `Chapter ${pad(pg.n)}`)
    : ({ steps: 'Steps', try: 'Try it', results: 'Results' } as Record<string, string>)[pg.view]!;
  const pager = <Pager prev={prevPage && label(prevPage, true)} next={nextPage && label(nextPage, true)}
    onPrev={() => prevPage && goTo(prevPage)} onNext={() => nextPage && goTo(nextPage)} />;
  // Present shows only the lessons, chapter after chapter: Steps, Try it and Results are not slides.
  const lessons: Page[] = mods.map(m => ({ n: m.n, view: 'learn' }));
  const at = mods.findIndex(m => m.n === current);
  const slidePrev = lessons[at - 1], slideNext = lessons[at + 1];
  const present = () => { setFromEnd(false); setPresenting(true); };
  const content = !inModule ? null
    : view === 'steps' ? (
      <Steps key={mod.folder} mod={mod} next={mods[current + 1]} pager={pager} doneCount={done[mod.folder] ?? 0}
        setDoneCount={n => setDone({ ...done, [mod.folder]: Math.max(n, done[mod.folder] ?? 0) })}
        outputs={outputs} setOutput={(k, o) => setOutputs(prev => ({ ...prev, [k]: o }))}
        onCode={(file, text) => setPanel({ kind: 'code', file, text })} />)
    : view === 'results' ? <Results current={current} level={level} showP95={has('latency')} showOrder={has('rerank')} pager={pager} />
    : view === 'try' ? <Chat chat={chat} has={hasHere} current={current} scope={{ module: pad(mod.n), title: mod.title }} onSource={(hit, n) => setPanel({ kind: 'source', hit, n })} />
    : null;
  const sidePanel = panel && <SidePanel panel={panel} mod={mod} doneCount={done[mod.folder] ?? 0} has={has} onClose={() => setPanel(null)} onSetup={() => { setPanel(null); setPresenting(false); setView('setup'); }} />;

  return (
    <div className="app">
      <Sidebar course={course} progress={progress} current={current} view={view} visible={visible} has={has} done={done}
        onOpen={open} onView={setView} teacher={teacher} onTeacher={() => setTeacher(!teacher)} />
      <main className="main">
        <div className="header">
          {inModule ? (
            <div className="crumb"><span>{course.phases[mod.phase]!.name}</span><ChevronRight /><b>{pad(mod.n)} · {mod.title}</b></div>
          ) : <div className="crumb"><b>{({ map: 'Course map', playground: 'Playground', documents: 'Documents', setup: 'Setup' } as Record<string, string>)[view]}</b></div>}
          {inModule && <div className="seg">{tabs.map(([v, name]) => <button key={v} className={v === view ? 'on' : ''} onClick={() => show(v)}>{name}</button>)}</div>}
          <div className="head-right">
            {here >= 0 && <>
              <button className={`icon-btn ${prevPage ? '' : 'dim'}`} title={prevPage ? `Back: ${label(prevPage, true)}` : 'This is the start'} onClick={() => prevPage && goTo(prevPage)}><ChevronLeft /></button>
              <button className="btn ghost xs" disabled={!nextPage} title={nextPage ? `Next: ${label(nextPage, true)}` : 'This is the end'} onClick={() => nextPage && goTo(nextPage)}>{nextPage ? label(nextPage) : 'The end'}<ChevronRight /></button>
            </>}
            {inModule && <>
              <button className="btn ghost xs" onClick={present} title="Present (P)"><Presentation />Present</button>
              <button className={`icon-btn ${panel?.kind === 'info' ? 'on' : ''}`} title="Chapter files" onClick={() => setPanel(panel?.kind === 'info' ? null : { kind: 'info' })}><PanelRight /></button>
            </>}
            <button className="icon-btn" title="Theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><SunMoon /></button>
          </div>
        </div>

        {view === 'map' && <CourseMap course={course} progress={progress} visible={visible} onOpen={open} teacher={teacher} onTeacher={() => setTeacher(!teacher)} />}
        {view === 'learn' && <Learn key={mod.folder} lesson={mod} eyebrow={`Chapter ${pad(mod.n)} · ${course.phases[mod.phase]!.name}`} pager={pager} onDone={() => nextPage && goTo(nextPage)} active={!presenting} />}
        {!presenting && content}
        {view === 'playground' && <Chat chat={chat} has={has} current={current} onSource={(hit, n) => setPanel({ kind: 'source', hit, n })} />}
        {view === 'documents' && <Documents />}
        {view === 'setup' && <Setup level={level} teacher={teacher} />}
      </main>

      {!presenting && sidePanel}
      {presenting && at >= 0 && (() => {
        const pg = lessons[at]!;
        const m = mods[pg.n]!;
        return <Present key={at} lesson={m} content={content} aside={sidePanel} fromEnd={fromEnd}
          eyebrow={`Chapter ${pad(pg.n)}`}
          title={`${pad(m.n)} · ${m.title}`}
          onClose={() => setPresenting(false)}
          onPrev={slidePrev && (() => { setFromEnd(true); goTo(slidePrev); })} prevLabel={slidePrev && label(slidePrev, true)}
          onNext={slideNext && (() => { setFromEnd(false); goTo(slideNext); })} nextLabel={slideNext && label(slideNext, true)} />;
      })()}
    </div>
  );
}

// ---------- Sidebar: only phases and tools you've reached ----------
function Sidebar(p: {
  course: Course; progress: number; current: number; view: View; visible: (n: number) => boolean; has: (f: Feature) => boolean;
  done: Record<string, number>; onOpen: (n: number, v?: View) => void; onView: (v: View) => void; teacher: boolean; onTeacher: () => void;
}) {
  // The phase holding the current module is open unless the reader folded it; any other phase is folded unless they opened it.
  const [fold, setFold] = useState<Record<number, boolean>>({});
  const { phases, modules } = p.course;
  const shown = phases.filter(ph => modules.some(m => m.phase === ph.n && p.visible(m.n)));
  const hiddenPhases = phases.length - shown.length;
  const currentPhase = modules[p.current]?.phase;
  // Moving to a module (Next, Back, the map) opens its phase and brings its row into view.
  useEffect(() => {
    if (currentPhase !== undefined) setFold(f => (currentPhase in f ? Object.fromEntries(Object.entries(f).filter(([k]) => Number(k) !== currentPhase)) : f));
    requestAnimationFrame(() => document.querySelector('.sidebar .mod.active')?.scrollIntoView({ block: 'nearest' }));
  }, [p.current, p.view]);
  const inModule = ['learn', 'steps', 'try', 'results'].includes(p.view);
  const lab: [Feature, typeof MessageSquare, string, View][] = [
    ['playground', MessageSquare, 'Playground', 'playground'], ['documents', Files, 'Documents', 'documents'],
  ];
  return (
    <aside className="sidebar">
      <div className="brand"><span><Layers />RAG Lab</span></div>
      <button className={`row ${p.view === 'map' ? 'active' : ''}`} onClick={() => p.onView('map')}><MapIcon />Course map</button>
      <div className="side-scroll">
        <div className="section">Course</div>
        {shown.map(ph => {
          const mods = modules.filter(m => m.phase === ph.n), visibleMods = mods.filter(m => p.visible(m.n));
          const isOpen = fold[ph.n] ?? ph.n === currentPhase;
          const toggle = () => setFold(f => ({ ...f, [ph.n]: !isOpen }));
          return (
            <div key={ph.n}>
              <button className={`phase ${isOpen ? '' : 'closed'}`} onClick={toggle} aria-expanded={isOpen}>
                <ChevronDown className="chev" />{ph.name}<span className="end mono muted">{mods.filter(m => m.n < p.progress).length}/{mods.length}</span>
              </button>
              {isOpen && visibleMods.map(m => (
                <button key={m.n} className={`mod ${m.n === p.current && inModule ? 'active' : ''} ${m.n > p.progress ? 'todo' : ''}`} onClick={() => p.onOpen(m.n)}
                  aria-current={m.n === p.current && inModule ? 'page' : undefined}>
                  <span className="num">{pad(m.n)}</span><span className="t">{m.title}</span>
                  <span className="end">{m.n < p.progress ? <Check /> : m.n === p.progress ? <span className="now-dot" /> : null}</span>
                </button>
              ))}
              {isOpen && mods.length > visibleMods.length && <div className="more">+{mods.length - visibleMods.length} more</div>}
            </div>
          );
        })}
        {hiddenPhases > 0 && <div className="more top">{hiddenPhases} more {hiddenPhases === 1 ? 'phase opens' : 'phases open'} as you go</div>}
        {(p.has('results') || p.has('documents')) && <div className="section">Lab</div>}
        {lab.filter(([f]) => p.has(f)).map(([, Icon, name, v]) => (
          <button key={v} className={`row ${p.view === v ? 'active' : ''}`} onClick={() => p.onView(v)}><Icon />{name}</button>
        ))}
        {p.has('results') && <button className="row" onClick={() => p.onOpen(p.current, 'results')}><Target />Scoreboard</button>}
      </div>
      <div className="side-foot">
        <button className={`row ${p.view === 'setup' ? 'active' : ''}`} onClick={() => p.onView('setup')}><Plug />Setup</button>
        <button className="row muted" onClick={p.onTeacher}>{p.teacher ? <EyeOff /> : <Eye />}{p.teacher ? 'Hide future chapters' : 'Teacher view'}</button>
      </div>
    </aside>
  );
}

function CourseMap(p: { course: Course; progress: number; visible: (n: number) => boolean; onOpen: (n: number) => void; teacher: boolean; onTeacher: () => void }) {
  const { phases, modules } = p.course;
  const shown = phases.filter(ph => modules.some(m => m.phase === ph.n && p.visible(m.n)));
  const hidden = phases.length - shown.length;
  const here = modules[p.progress]!;
  return (
    <div className="scroll"><div className="col map">
      <h1>RAG, from basics to production</h1>
      <p className="muted" style={{ margin: 0 }}>You're building an HR assistant for Acme. Each chapter starts with a problem it runs into, and builds only what fixes it.</p>
      <div className="phase-list">
        {shown.map(ph => {
          const mods = modules.filter(m => m.phase === ph.n), d = mods.filter(m => m.n < p.progress).length;
          const state = d === mods.length ? 'Done' : mods.some(m => m.n === p.progress) ? 'In progress' : '';
          return (
            <button key={ph.n} className="prow" onClick={() => p.onOpen((mods.find(m => m.n >= p.progress) ?? mods[0]!).n)}>
              <span className="pn">{ph.n}</span><span><span className="pt">{ph.name}</span><br /><span className="pd">{ph.desc}</span></span>
              <span className="end">{state}<span className="mono">{d}/{mods.length}</span><ChevronRight /></span>
            </button>
          );
        })}
        {hidden > 0 && <div className="prow" style={{ cursor: 'default' }}><span /><span className="pd">{hidden} more {hidden === 1 ? 'phase. It opens' : 'phases. Each one opens'} when you get there.</span><span /></div>}
      </div>
      <div style={{ marginTop: 20, display: 'flex', gap: 6 }}>
        {p.progress === 0 ? <button className="btn default" onClick={() => p.onOpen(0)}>Start<ArrowRight /></button>
          : <button className="btn default" onClick={() => p.onOpen(p.progress)}>Continue with {pad(here.n)} · {here.title}<ArrowRight /></button>}
        <button className="btn ghost" onClick={p.onTeacher}>{p.teacher ? 'Hide future chapters' : 'Teacher view: show whole course'}</button>
      </div>
    </div></div>
  );
}

// ---------- Learn: one part at a time ----------
const Html = ({ html, className }: { html: string; className?: string }) => <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
/** One beat of a lesson: its text, or a live visual (```viz name``` in the README) with the note after it.
 *  When the beat says “Build it: step 03”, those real steps can be run right here, under the theory. */
const BeatView = ({ beat, mod }: { beat: Beat; mod?: Module }) => <>
  {beat.html && <Html html={beat.html} />}
  {beat.viz && <><div className="try-label">Try it</div><Viz name={beat.viz.viz} arg={beat.viz.arg} /></>}
  {beat.after && <Html html={beat.after} />}
  {mod && <RunLive mod={mod} steps={stepsIn(beat.html + (beat.after ?? ''), mod)} />}
</>;

/** The steps a “Build it:” line names: “step 03”, “steps 06–12”, “steps 08, 10–11, 13”. */
function stepsIn(html: string, mod: Module): Step[] {
  const line = html.split(/Build it:/)[1]?.split(/<\/p>/)[0];
  if (!line) return [];
  const nums = new Set<number>();
  for (const [, list] of line.matchAll(/steps? ((?:\d{2}(?:[–-]\d{2})?(?:, | and )?)+)/g))
    for (const part of list!.split(/, | and /)) {
      const [a, b] = part.split(/[–-]/).map(Number);
      if (!a) continue;
      for (let n = a; n <= (b ?? a); n++) nums.add(n);
    }
  return mod.steps.filter(s => s.kind === 'run' && nums.has(Number(s.file.slice(0, 2))));
}

/** Run the real step file from inside the lesson or a slide, and show its output right there. */
function RunLive({ mod, steps }: { mod: Module; steps: Step[] }) {
  const [out, setOut] = useState<{ file: string; text: string; running: boolean; code?: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  if (!steps.length) return null;
  const run = async (step: Step) => {
    setOut({ file: step.file, text: '', running: true });
    const res = await fetch('/api/run', { method: 'POST', body: JSON.stringify({ folder: mod.folder, file: step.file, args: step.input ? [step.input.value] : [] }) });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += value;
      setOut({ file: step.file, text: text.replace(/\n\0-?\d+$/, ''), running: true });
      box.current?.scrollTo({ top: box.current.scrollHeight });
    }
    setOut({ file: step.file, text: text.replace(/\n\0-?\d+$/, ''), running: false, code: Number(text.match(/\n\0(-?\d+)$/)?.[1] ?? 1) });
  };
  return (
    <div className="run-live">
      <div className="run-live-bar">
        <span className="lbl">Run it live</span>
        {steps.map(s => (
          <button key={s.file} className={`btn ${out?.file === s.file ? 'default' : 'outline'} xs`} disabled={out?.running} onClick={() => run(s)}
            title={s.manual ? `${s.why} (${s.manual})` : s.why}>
            <Play />{s.file.slice(0, 2)} · {s.title}{s.manual ? ' ·  slow' : ''}
          </button>
        ))}
      </div>
      {out && <div className="term" ref={box}>{out.text || (out.running ? 'Running on your machine…' : ' ')}
        {!out.running && <div className="exit">{out.code === 0 ? '✓ done' : `exited with ${out.code}: check the services on the Setup page`}</div>}</div>}
    </div>
  );
}

/** Back / Next at the bottom of every page on the course path. Nothing needs finishing first. */
function Pager({ prev, next, onPrev, onNext }: { prev?: string; next?: string; onPrev: () => void; onNext: () => void }) {
  return (
    <div className="pager">
      {prev ? <button className="btn ghost sm" onClick={onPrev}><ArrowLeft /><span><small>Back</small>{prev}</span></button> : <span />}
      {next ? <button className="btn default sm" onClick={onNext}><span><small>Next</small>{next}</span><ArrowRight /></button> : <span className="muted">The end of the course.</span>}
    </div>
  );
}

function Learn({ lesson: mod, eyebrow, pager, onDone, active }: { lesson: Module; eyebrow: string; pager: ReactNode; onDone: () => void; active: boolean }) {
  // One beat at a time: each section's explanation first, then its visual to play with.
  const intro = beatsOf(mod.intro);
  const parts = [
    <section key="intro"><div className="eyebrow">{eyebrow}</div><h1>{mod.title}</h1>{mod.lede && <Html className="lede" html={mod.lede} />}{!intro[0]!.viz && <BeatView beat={intro[0]!} mod={mod} />}</section>,
    ...intro.filter((b, i) => i > 0 || b.viz).map((b, i) => <section key={`intro-${i}`}><BeatView beat={b} mod={mod} /></section>),
    ...mod.parts.flatMap(part => beatsOf(part.html).map((b, i) => <section key={`${part.title}-${i}`}>{i === 0 && <h2>{part.title}</h2>}<BeatView beat={b} mod={mod} /></section>)),
  ];
  const [shown, setShown] = useState(1);
  const sections = useRef<HTMLDivElement>(null);
  const next = () => { if (shown >= parts.length) return onDone(); setShown(shown + 1); };
  useEffect(() => { if (shown > 1) sections.current?.children[shown - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [shown]);
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === ' ' && !(e.target as HTMLElement).closest?.('input,textarea')) { e.preventDefault(); next(); } };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
  return (
    <div className="scroll"><article className="col lesson">
      <div ref={sections}>{parts.slice(0, shown).map((el, i) => <div key={i} className={i > 0 ? 'rise' : ''}>{el}</div>)}</div>
      {shown < parts.length ? (
        <div className="reveal">
          <button className="btn default" onClick={next}>Continue</button>
          <span className="hint"><kbd>Space</kbd></span>
          <span className="progress">{parts.map((_, i) => <i key={i} className={i < shown ? 'on' : ''} />)}</span>
          <button className="btn ghost xs skip muted" onClick={() => setShown(parts.length)}>Show all</button>
        </div>
      ) : pager}
    </article></div>
  );
}

// ---------- Steps: run the real files; the next problem appears at the end ----------
function Steps(p: {
  mod: Module; next?: Module; pager: ReactNode; doneCount: number; setDoneCount: (n: number) => void;
  outputs: Record<string, Output>; setOutput: (key: string, o: Output) => void;
  onCode: (file: string, text: string) => void;
}) {
  const { mod, doneCount } = p;
  const [openStep, setOpenStep] = useState(Math.min(doneCount, mod.steps.length - 1));
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const inputOf = (s: Module['steps'][number]) => inputs[`${mod.folder}/${s.file}`] ?? s.input?.value ?? '';
  const running = Object.entries(p.outputs).some(([k, o]) => k.startsWith(mod.folder) && o.running);
  const term = useRef<HTMLDivElement>(null);
  // The database and queues as they were just before each run, so the workbench can show what the run changed.
  const [before, setBefore] = useState<Record<string, { db?: DbSnap; queues?: QueueSnap }>>({});

  async function run(i: number) {
    const step = mod.steps[i]!, key = `${mod.folder}/${step.file}`;
    setOpenStep(i);
    if (step.kind === 'read') { p.onCode(step.file, await (await fetch(`/api/source/${mod.folder}/${step.file}`)).text()); p.setDoneCount(i + 1); return; }
    const snap = (url: string) => fetch(url).then(r => (r.ok ? r.json() : undefined)).catch(() => undefined);
    const [db, queues] = await Promise.all([step.uses.includes('db') ? snap('/api/db') : undefined, step.uses.includes('queue') ? snap('/api/queues') : undefined]);
    setBefore(b => ({ ...b, [key]: { db, queues } }));
    p.setOutput(key, { text: '', running: true });
    const res = await fetch('/api/run', { method: 'POST', body: JSON.stringify({ folder: mod.folder, file: step.file, args: step.input ? [inputOf(step)] : [] }) });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += value;
      p.setOutput(key, { text: text.replace(/\n\0-?\d+$/, ''), running: true });
      term.current?.scrollTo({ top: term.current.scrollHeight });
    }
    const code = Number(text.match(/\n\0(-?\d+)$/)?.[1] ?? 1);
    p.setOutput(key, { text: text.replace(/\n\0-?\d+$/, ''), running: false, code });
    if (code === 0) p.setDoneCount(i + 1);
  }
  // Live: opening a quick step runs the real file once. Slow or data-changing steps wait for Run.
  const started = useRef(new Set<string>());
  useEffect(() => {
    const s = mod.steps[openStep], key = s && `${mod.folder}/${s.file}`;
    if (!s || s.kind !== 'run' || s.manual || p.outputs[key!] || started.current.has(key!)) return;
    started.current.add(key!); run(openStep);
  }, [openStep]);

  const finished = doneCount >= mod.steps.length && !running;
  return (
    <div className="scroll"><div className="col steps">
      <h1>Steps</h1>
      <p className="muted" style={{ margin: 0 }}>The real code, running on your machine (the same as <span className="mono">node modules/{mod.folder}/…</span> in a terminal). Open a step and it runs.</p>
      {mod.steps.length === 0 && <div className="empty">No steps in this chapter yet.</div>}
      {mod.steps.length > 0 && <div className="steplist">
        {mod.steps.map((s, i) => {
          const key = `${mod.folder}/${s.file}`, out = p.outputs[key];
          const isDone = i < doneCount, isOpen = i === openStep;
          const status = out?.running ? <span>Running…</span> : isDone ? <><span>Done</span><Check /></> : i === doneCount ? <span>Next</span> : null;
          return (
            <div key={s.file} className={`srow ${i > doneCount ? 'todo' : ''}`}>
              <button className="shead" onClick={() => setOpenStep(isOpen ? -1 : i)}>
                <span className="snum">{pad(i + 1)}</span><span className="stitle">{s.title}</span>
                <span className="end">{status}{isOpen ? <ChevronDown /> : <ChevronRight />}</span>
              </button>
              {isOpen && <div className="sbody">
                <p>{s.why}</p>
                {s.manual && !out && <p className="muted" style={{ marginTop: -4 }}>{s.manual} Press Run when you're ready.</p>}
                <div className="cmd">
                  <button className={`btn ${isDone ? 'outline' : 'default'} sm`} disabled={out?.running} onClick={() => run(i)}>
                    {out?.running ? <LoaderCircle className="spin" /> : isDone ? <RotateCcw /> : <Play />}{s.kind === 'read' ? 'Read' : isDone ? 'Run again' : 'Run'}
                  </button>
                  {isDone && i + 1 < mod.steps.length && i + 1 === Math.min(doneCount, mod.steps.length - 1) && !out?.running &&
                    <button className="btn default sm" onClick={() => setOpenStep(i + 1)}>Next step<ArrowRight /></button>}
                </div>
                {s.input && <div className="args"><span className="muted">{s.input.label}</span>
                  <input value={inputOf(s)} onChange={e => setInputs({ ...inputs, [key]: e.target.value })}
                    onKeyDown={e => e.key === 'Enter' && !out?.running && run(i)} />
                  <span className="hint"><kbd>Enter</kbd> runs it</span></div>}
                {s.kind === 'run' && <div className="bench">
                  <CodeView folder={mod.folder} file={s.file} />
                  <div className="pane">
                    <div className="pane-head"><span>What it printed {out?.running && <span className="live">running</span>}</span><span className="mono muted">$ node {s.file}{s.input ? ` "${inputOf(s)}"` : ''}</span></div>
                    {out ? <div className="term" ref={term}>{out.text || ' '}
                      {!out.running && out.code !== 0 && <span className="exit">{'\n'}Stopped with exit code {out.code}. Read the message above.</span>}</div>
                      : <p className="muted pad">Not run yet. Press <b>Run</b>.</p>}
                  </div>
                </div>}
                {s.uses.includes('queue') && <QueueView live={!!out?.running} before={before[key]?.queues} />}
                {s.uses.includes('db') && <DbView live={!!out?.running} before={before[key]?.db} folder={mod.folder} file={s.file} />}
                {out && !out.running && out.code !== 0 && i === doneCount &&
                  <button className="btn ghost xs muted" style={{ marginTop: 8 }} onClick={() => p.setDoneCount(i + 1)}>Skip this step for now</button>}
              </div>}
            </div>
          );
        })}
      </div>}
      {finished && mod.steps.length > 0 && (p.next ? (
        <div className="finish rise">
          <div className="muted">Chapter {pad(mod.n)} done. Then this happens:</div>
          <Html html={`<p>${mod.next ?? p.next.intro}</p>`} />
        </div>
      ) : (
        <div className="finish rise"><div className="muted">Course done.</div>
          <p>You started with a chat model that guessed Acme's leave policy. You finished with a measured, tested, multi-company RAG system running on your own machine.</p></div>
      ))}
      {p.pager}
    </div></div>
  );
}

// ---------- Results: SCOREBOARD.md, only rows from chapters you've reached ----------
type Row = { date: string; module: string; setup: string; recall5: number; hit1: number; mrr: number; correct: number | null; p95: string };
function Results({ current, level, showP95, showOrder, pager }: { current: number; level: number; showP95: boolean; showOrder: boolean; pager: ReactNode }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { fetch('/api/scoreboard').then(r => r.json()).then(setRows); }, []);
  if (!rows) return null;
  const num = (r: Row) => (/^\d+$/.test(r.module) ? Number(r.module) - 1 : null); // the file says chapter 4; the app counts from 0
  const shown = rows.filter(r => num(r) === null || num(r)! <= level);
  const mine = shown.filter(r => num(r) === current), before = shown.filter(r => num(r) !== null && num(r)! < current).at(-1);
  const anyCorrect = shown.some(r => r.correct !== null);
  const note = !shown.length ? 'No runs yet. Run the eval steps and your numbers appear here.'
    : mine.length && before ? `This chapter moved recall@5 from ${before.recall5.toFixed(2)} to ${mine.at(-1)!.recall5.toFixed(2)}${showOrder ? `, and hit@1 from ${before.hit1.toFixed(2)} to ${mine.at(-1)!.hit1.toFixed(2)}` : ''}.`
    : mine.length ? 'Your first numbers. From now on, every change is checked against this answer key.'
    : 'This chapter has no row yet: run its eval step, or it is about the system rather than search quality.';
  return (
    <div className="scroll"><div className="col results">
      <h1>Results</h1>
      <p className="muted" style={{ margin: '0 0 18px' }}>The same test questions after each change, from <span className="mono">SCOREBOARD.md</span>. These are your own runs.</p>
      {shown.length > 0 && <div className="frame"><table>
        <thead><tr><th>Chapter</th><th>Setup</th><th>recall@5</th>{showOrder && <><th>hit@1</th><th>MRR</th></>}{anyCorrect && <th>Correct</th>}{showP95 && <th>p95</th>}</tr></thead>
        <tbody>{shown.map((r, i) => (
          <tr key={i} className={num(r) === current ? 'cur' : ''}>
            <td className="mono">{r.module}</td><td>{r.setup}</td>
            <td><div className="cellbar"><div className="meter"><i style={{ width: `${r.recall5 * 100}%` }} /></div><span className="mono">{r.recall5.toFixed(2)}</span></div></td>
            {showOrder && <><td className="mono">{r.hit1.toFixed(2)}</td><td className="mono">{r.mrr.toFixed(2)}</td></>}
            {anyCorrect && <td className="mono">{r.correct?.toFixed(2) ?? '—'}</td>}{showP95 && <td className="mono">{r.p95}</td>}
          </tr>
        ))}</tbody>
      </table></div>}
      <p>{note}</p>
      {pager}
    </div></div>
  );
}

// ---------- Right panel ----------
function SidePanel({ panel, mod, doneCount, has, onClose, onSetup }: { panel: Panel; mod: Module; doneCount: number; has: (f: Feature) => boolean; onClose: () => void; onSetup: () => void }) {
  const [status, setStatus] = useState<Record<string, boolean> | null>(null);
  useEffect(() => { if (panel.kind === 'info') fetch('/api/status').then(r => r.json()).then(setStatus); }, [panel.kind]);
  const head = (icon: React.ReactNode, title: string) => (
    <div className="panel-head">{icon}<span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span><div className="end"><button className="icon-btn" onClick={onClose}><X /></button></div></div>
  );
  if (panel.kind === 'code') return <aside className="panel" style={{ width: 520 }}>{head(<Code />, panel.file)}<div className="panel-body"><div className="code-view" dangerouslySetInnerHTML={{ __html: highlight(panel.text, langOf(panel.file)) }} /></div></aside>;
  if (panel.kind === 'source') {
    const h = panel.hit;
    return (
      <aside className="panel">{head(<Files />, h.path)}
        <div className="panel-body">
          <div className="plist mono" style={{ marginBottom: 14 }}>
            <div><span className="muted">source</span><span>[{panel.n}]</span></div>
            {h.page && <div><span className="muted">page</span><span>{h.page}</span></div>}
            {h.status && <div><span className="muted">version</span><span>{h.status}</span></div>}
            <div><span className="muted">score</span><span>{Number(h.score).toFixed(3)}</span></div>
          </div>
          <div className="doc-text"><h5>{h.heading}</h5><p style={{ whiteSpace: 'pre-wrap' }}><mark>{h.content}</mark></p></div>
        </div>
      </aside>
    );
  }
  const needs: [string, string][] = [...(mod.n >= 2 ? [['embedder', 'Embedder']] : []), ...(has('postgres') ? [['postgres', 'Postgres']] : []), ...(mod.n >= 3 ? [['docling', 'Docling (OCR)']] : []), ...(mod.n === 0 ? [['nextWord', 'Small LLM']] : []),
    ...(has('playground') || mod.n <= 1 ? [['chat', 'ChatGPT']] : []), ...(has('redis') ? [['redis', 'Redis']] : []), ...(mod.n === 7 ? [['embedderSmall', 'Small embedder']] : []), ...(has('rerank') ? [['reranker', 'Reranker']] : [])] as [string, string][];
  return (
    <aside className="panel">{head(<Folder />, mod.folder)}
      <div className="panel-body">
        <div className="plabel">Files</div>
        <div className="plist mono"><div><span>README.md</span><span className="muted">lesson</span></div>
          {mod.steps.map((s, i) => <div key={s.file}><span>{s.file}</span><span className="muted">{i < doneCount ? 'done' : i === doneCount ? 'next' : ''}</span></div>)}</div>
        <div className="plabel">Needs</div>
        <div className="plist">{needs.map(([id, name]) => <div key={id}><span>{name}</span>{status ? <span className={`dot ${status[id] ? '' : 'warn'}`} title={status[id] ? 'running' : 'not running'} /> : <span className="muted">…</span>}</div>)}</div>
        {status && needs.some(([id]) => !status[id]) && <p className="muted" style={{ fontSize: 12 }}>Orange = not running. <button className="btn outline xs" onClick={onSetup}><Plug />Open Setup</button></p>}
      </div>
    </aside>
  );
}

// ---------- Present: slides built from the lesson ----------
/** Shrinks a slide's content (never below 60%) so it fits the screen; re-fits when a visual grows or the window changes. */
// Uses a transform, not CSS zoom: zoom re-wraps the text, which changes the height, which re-fits again (the slide jumped).
function Fit({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });
  useEffect(() => {
    const el = inner.current, view = outer.current?.parentElement?.parentElement; // the scrolling area around the slide
    if (!el || !view) return;
    const measure = () => {
      const natural = el.offsetHeight; // layout height, which the transform never changes
      const room = view.clientHeight - 48; // the slide's own top and bottom padding
      const scale = Math.max(0.6, Math.min(1, room / natural));
      setFit(prev => (Math.abs(prev.scale - scale) > 0.01 || Math.abs(prev.height - natural) > 1 ? { scale, height: natural } : prev));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el); ro.observe(view);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} style={{ height: fit.height ? fit.height * fit.scale : undefined }}>
      <div ref={inner} style={{ transform: fit.scale < 1 ? `scale(${fit.scale})` : undefined, transformOrigin: 'top center' }}>{children}</div>
    </div>
  );
}

function Present({ lesson, content, aside, title, eyebrow, fromEnd, onClose, onPrev, onNext, prevLabel, nextLabel }: {
  lesson?: Module; content?: ReactNode; aside?: ReactNode; title: string; eyebrow: string; fromEnd: boolean;
  onClose: () => void; onPrev?: () => void; onNext?: () => void; prevLabel?: string; nextLabel?: string;
}) {
  // Exactly what the page shows: a lesson's beats (theory, then each Try it visual) one per slide;
  // Steps, Try it and Results as one full-screen slide.
  type Slide = { title?: string; beat?: Beat; cover?: boolean };
  const slides: Slide[] = !lesson ? [{}] : (() => {
    const intro = beatsOf(lesson.intro);
    return [
      { cover: true, beat: intro[0]!.viz ? undefined : intro[0] },
      ...intro.filter((b, i) => i > 0 || b.viz).map(beat => ({ beat })),
      ...lesson.parts.flatMap(part => beatsOf(part.html).map(beat => ({ title: part.title, beat }))),
    ];
  })();
  const [s, setS] = useState(fromEnd ? slides.length - 1 : 0);
  const first = s === 0, last = s === slides.length - 1;
  // Past the last slide: the next page on the path. Before the first: the previous page, at its last slide.
  const go = (d: number) => {
    if (d > 0 && last) return onNext?.();
    if (d < 0 && first) return onPrev?.();
    setS(s + d);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input,textarea,select')) return; // typing or sliding in a visual
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'Escape') onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
  const slide = slides[s]!;
  return (
    <div className="present">
      <div className="present-top"><span>{title}</span><span className="end">{lesson && <span className="mono">{s + 1} / {slides.length}</span>}<button className="icon-btn" onClick={onClose} title="Exit (Esc)"><X /></button></span></div>
      <div className="present-body">
        {lesson ? (
          <div style={{ flex: 1, display: 'flex', overflow: 'auto' }}><div key={s} className={`slide on ${slide.beat?.viz ? 'play' : ''}`}><Fit>
            {slide.cover ? <><div className="eyebrow">{eyebrow}</div><h1>{lesson.title}</h1>{lesson.lede && <Html html={`<p>${lesson.lede}</p>`} />}</>
              : slide.title && <h2>{slide.title}</h2>}
            {slide.beat && <BeatView beat={slide.beat} mod={lesson} />}
          </Fit></div></div>
        ) : <div className="present-page">{content}</div>}
        {aside}
      </div>
      <div className="present-bottom">
        <button className="btn ghost sm" onClick={() => go(-1)} disabled={first && !onPrev}><ArrowLeft />{first && prevLabel ? `Back: ${prevLabel}` : 'Back'}</button>
        <span className="progress">{lesson && slides.map((_, i) => <i key={i} className={i <= s ? 'on' : ''} />)}</span>
        <button className="btn default sm" onClick={() => go(1)} disabled={last && !onNext}>{last ? (nextLabel ? `Next: ${nextLabel}` : 'The end') : 'Next'}<ArrowRight /></button>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
