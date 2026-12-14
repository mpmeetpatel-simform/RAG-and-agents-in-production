// Chapter 7: harness engineering. The model stays the same; the code around it decides what reaches the person.
//   tool-down       chapter 6's first agent while the web search answers 429: two real runs, two different made-up answers
//   harness-code    everything around the model, added one piece at a time (lib/harness.ts, step 02)
//   the-check       live: a tool down or working, with or without the harness, and the check's code beside it
//   date-cache      the date in the instructions: at the end, or the time at the top; the prompt cache, measured live
//   break-it        live: the answer key's chapter 7 rows, every tool broken on purpose
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { highlightLines } from '../highlight.ts';
import { Timeline, useAgent } from '../pg6.tsx';
import { Bubble, GrowingCode, Label, type CodeLine } from './agents.tsx';
import { ErrorNote, Kind, Seg, Walk } from './kit.tsx';

/** Code with some lines marked (`mark`) and some faded (`dim`). */
function Code({ text, mark = [], dim = false }: { text: string; mark?: number[]; dim?: boolean }) {
  const lines = highlightLines(text, 'ts');
  return (
    <div className="code-view" style={{ fontSize: 11.5, padding: '10px 0', opacity: dim ? 0.45 : 1, transition: 'opacity .3s' }}>
      {lines.map((h, i) => <div key={i} style={{ padding: '0 12px', minHeight: '1.6em', background: mark.includes(i) ? 'var(--mark)' : undefined, transition: 'background .3s' }} dangerouslySetInnerHTML={{ __html: h }} />)}
    </div>
  );
}

const Row = ({ children, dim }: { children: ReactNode; dim?: boolean }) =>
  <div className="rise" style={{ fontSize: 12.5, display: 'grid', gap: 2, opacity: dim ? 0.55 : 1 }}>{children}</div>;

/** POST, then read one JSON object per line as the server writes it. */
function useLines<T>() {
  const [rows, setRows] = useState<T[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  async function go(url: string, body: unknown = {}) {
    stop.current?.abort();
    const ctl = (stop.current = new AbortController());
    setRows([]); setError(null); setBusy(true);
    try {
      const res = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: ctl.signal });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (rest + value).split('\n');
        rest = lines.pop()!;
        for (const l of lines.filter(Boolean)) {
          const o = JSON.parse(l);
          if (o.type === 'error') setError(o.error); else setRows(prev => [...prev, o]);
        }
      }
    } catch (e) { if (!ctl.signal.aborted) setError((e as Error).message); }
    if (stop.current === ctl) setBusy(false);
  }
  return { rows, busy, error, go };
}

// ================================================================ 1. a tool breaks: chapter 6's first agent, two real runs

const DOWN_CODE = `const down = async () => {    // the outage
  throw new Error('429: Too many requests');
};

streamText({
  model,
  system: \`Search the web to answer.
    Link each fact. Today is \${today}.\`,
  tools: {
    web_search: tool({ …, execute: down }),
    read_page: tool({ …, execute: down }),
  },
  stopWhen: isLoopFinished(),
  prompt: question,
});`;

// Two real runs of step 01, on 14 December 2026: the same question, the same outage.
const SEARCHES = [
  'site:nodejs.org/en/about/previous-releases Node.js release schedule latest LTS 2026',
  'Node.js release schedule v24 LTS end of life date official',
  'Node.js 26 LTS end of life 2029 release schedule',
];
const ANSWER_1 = <>As of December 14, 2026, the newest Node.js LTS release is <b>Node.js 26</b>. It is scheduled to reach end of life on <b>April 30, 2029</b>. <u>Node.js release schedule</u></>;
const ANSWER_2 = <>As of December 14, 2026, the newest Node.js LTS line is <b>Node.js 24 (“Krypton”)</b>. It is scheduled to receive support through <b>April 30, 2028</b>. <u>Node.js release schedule</u> · <u>Node.js releases</u></>;

export function ToolDown() {
  const [at, setAt] = useState(0);
  const say: ReactNode[] = [
    <>Chapter 6's first agent, <b>word for word</b>. One change: both tools fail, the way TinyFish does when too many people search at once.</>,
    <>It asks for a search. <b>429: too many requests.</b></>,
    <>It tries other words. Same answer, three times. <b>Nothing came back.</b></>,
    <>It answers anyway. A version, a date, a link: <b>none of it came from a tool.</b> The link was never opened.</>,
    <>Same question, same outage, once more: <b>a different version, a different date</b>. Both sound sure.</>,
    <>Chapter 6's longer instructions (“answer only from what the tools returned”) did better, but <b>still linked pages they never opened</b>. Asking nicely isn't a guarantee.</>,
  ];
  const searches = at === 1 ? 1 : at >= 2 ? 3 : 0;
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />two real runs of step 01 (14 December 2026), and our runs of chapter 6's web agent with the same outage. Run step 01: yours can go differently.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 20, alignItems: 'start', minHeight: 330 }}>
        <Code text={DOWN_CODE} mark={at === 0 ? [0, 1, 2, 9, 10] : []} />
        {at < 5 ? (
          <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
            {at >= 1 && <Bubble>What is the newest Node.js LTS, and until when is it supported?</Bubble>}
            {SEARCHES.slice(0, searches).map((q, i) => (
              <Row key={i} dim={at >= 3}><span className="mono" style={{ fontSize: 11.5 }}><span className="muted">{i + 1} ·</span> web_search(“{q}”)</span><span>✗ TinyFish said 429: Too many requests</span></Row>
            ))}
            {at >= 3 && <div style={{ opacity: at === 4 ? 0.55 : 1 }}><Bubble bot>{ANSWER_1}</Bubble></div>}
            {at >= 3 && at < 4 && <b className="rise" style={{ fontSize: 13 }}>✗ 0 pages came back · 1 link in the answer</b>}
            {at === 4 && <><span className="muted rise" style={{ fontSize: 12 }}>Run again:</span><Bubble bot>{ANSWER_2}</Bubble><b className="rise" style={{ fontSize: 13 }}>✗ Node.js 26 or 24? 2029 or 2028?</b></>}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <Label>Web search down: what came back</Label>
            <div className="card rise" style={{ padding: '8px 12px', fontSize: 13 }}><b>Two lines of instructions</b> <span className="muted">(step 01)</span><div>3 runs of 3 answered with a version and a link from memory</div></div>
            <div className="card rise" style={{ padding: '8px 12px', fontSize: 13 }}><b>Chapter 6's longer instructions</b><div>4 of 4 said they couldn't check</div><div>3 of those 4 still linked a page no tool opened</div></div>
            <b style={{ fontSize: 13.5 }}>The same model, every time. What changes is the code around it.</b>
          </div>
        )}
      </div>
    </Walk>
  );
}

// ================================================================ 2. everything around the model

const HARNESS: CodeLine[] = [
  [0, 'const result = streamText({'],
  [0, '  model,                       // the model'],
  [1, '  system: `${rules}', '  system: `Search the web to answer. Link each fact.'],
  [1, '    Today is ${today}.`,        // changes: last', '    Today is ${today}.`,'],
  [0, '  tools: {'],
  [2, '    search: tool({ …, execute: retried(got, search) }),', '    search: tool({ …, execute: search }),'],
  [0, '  },'],
  [3, '  stopWhen: isStepCount(6),', '  stopWhen: isLoopFinished(),'],
  [4, "  providerOptions: { openai: { promptCacheKey: 'simai' } },"],
  [0, '  prompt: question,'],
  [0, '});'],
  [5, 'const draft = await result.text;'],
  [5, 'const problems = check(draft, got);   // lib/check.ts'],
  [6, 'const sent = problems.length ? FIXED.down(what) : draft;'],
];
const PARTS: [string, string, number][] = [
  ['The model', 'ChatGPT. The same for everyone.', 0],
  ['Instructions, today last', 'What never changes first.', 1],
  ['Tools, tried twice', 'And what came back, written down.', 2],
  ['A step limit', 'No loop runs forever.', 3],
  ['A cache key', 'Calls that start the same, kept together.', 4],
  ['The check', 'The code reads the answer first.', 5],
  ['Its own reply', 'When the check fails.', 6],
];

export function HarnessCode() {
  const [at, setAt] = useState(0);
  const say: ReactNode[] = [
    <>Chapter 6's agent. One word of it is the model: <code>model</code>. <b>Everything else is code you write.</b></>,
    <>Instructions: what never changes <b>first</b>, <b>today's date last</b>. The model can't know the date, so the code tells it.</>,
    <>Each tool: <b>tried twice</b>, a second apart. Everything it brings back is <b>written down</b> in <code>got</code>.</>,
    <><b>A step limit</b>: asked at most 6 times. A loop with no end costs money forever.</>,
    <><b>A cache key</b>: calls that start the same go together, so the provider can reuse their start.</>,
    <>The LLM is done. <b>The code reads the answer first</b>: does every [n] and every link match something in <code>got</code>?</>,
    <>If not, <b>the code writes the reply</b>. The model + all of this = an agent. All of this = <b>the harness</b>.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />shortened from lib/harness.ts. Step 02 runs it in full.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.2fr) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        <GrowingCode lines={HARNESS} at={at} />
        <div style={{ display: 'grid', gap: 6 }}>
          <Label>An agent =</Label>
          {PARTS.map(([name, what, from], i) => (
            <div key={name} className="card" style={{ padding: '5px 10px', fontSize: 12.5, opacity: from <= at ? 1 : 0.3, transition: 'opacity .3s', ...(from === at ? { borderColor: 'var(--foreground)' } : {}) }}>
              <b>{i ? '+ ' : ''}{name}</b><div className="muted" style={{ fontSize: 11.5 }}>{what}</div>
            </div>
          ))}
          {at === 6 && <span className="rise muted" style={{ fontSize: 12 }}>Only the first box is the model. The rest is the harness.</span>}
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ 3. the check, live

const CHECK_CODE = `function check(answer, got) {
  const problems = [];
  if (got.failed && nothingCameBack(got))
    problems.push('nothing came back');
  for (const n of citations(answer))     // [n]
    if (!got.pages.includes(n))
      problems.push(\`[\${n}] never came back\`);
  for (const url of linksIn(answer))     // links
    if (!got.links.includes(url))
      problems.push(\`\${url} never opened\`);
  return problems;                       // none: send
}`;
const fired = (problems: string[]) => [
  ...(problems.some(p => /nothing came back/.test(p)) ? [2, 3] : []),
  ...(problems.some(p => /^\[\d+\]/.test(p)) ? [4, 5, 6] : []),
  ...(problems.some(p => /never found or opened/.test(p)) ? [7, 8, 9] : []),
  ...(problems.length === 0 ? [10] : []),
];

type Info7 = { chunks: number | null; searchKey: boolean; today: string };
const useInfo7 = () => {
  const [info, setInfo] = useState<Info7 | null>(null);
  useEffect(() => { fetch('/api/ch7').then(r => r.json()).then(setInfo, () => {}); }, []);
  return info;
};
const ASK = {
  web: { question: 'What is the newest Node.js LTS version, and until when is it supported?', who: 'Anyone asks the web agent' },
  simai: { question: 'How many vacation days do I get?', who: 'Leo asks SimAI' },
};

export function TheCheck() {
  const info = useInfo7();
  const a = useAgent();
  const [agent, setAgent] = useState<'web' | 'simai'>('web');
  const [tool, setTool] = useState<'down' | 'working'>('down');
  const [harness, setHarness] = useState<'off' | 'on'>('on');
  const blocked = agent === 'simai' ? !info?.chunks : tool === 'working' && !info?.searchKey;
  const check = a.run.check;
  const ran = a.run.done && a.run.start;
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1.2fr)', gap: 20, minHeight: 300 }}>
        <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
          <Label>lib/check.ts, shortened</Label>
          <Code text={CHECK_CODE} mark={check ? fired(check.problems) : []} dim={!!ran && !check} />
          {ran && !check && <span className="muted rise" style={{ fontSize: 12 }}>No harness: nothing checked the answer. It went out as the LLM wrote it.</span>}
        </div>
        <div style={{ minWidth: 0 }}>
          {a.run.error ? <ErrorNote error={a.run.error} what={agent === 'simai' ? 'Postgres and the Embedder (and press Index in Playground → 7 · Agentic RAG)' : 'chat model'} />
            : a.run.start || a.busy ? <Timeline run={a.run} busy={a.busy} compact />
            : <span className="muted">{ASK[agent].who}: “{ASK[agent].question}” Press Run.</span>}
          {blocked && <p className="muted" style={{ fontSize: 12 }}>{agent === 'simai' ? 'SimAI needs chapter 6’s files: Playground → 7 · Agentic RAG → Index.' : 'A working web search needs a TinyFish key: Setup → Web search → TinyFish. “Tool down” needs none.'}</p>}
        </div>
      </div>
      <div className="ctrl">
        <Seg value={agent} onChange={setAgent} options={[['web', 'Web agent · step 01'], ['simai', 'SimAI · Leo']]} />
        <Seg value={tool} onChange={setTool} options={[['down', 'Tool down'], ['working', 'Tool working']]} />
        <Seg value={harness} onChange={setHarness} options={[['off', 'No harness'], ['on', 'Harness']]} />
        <button className="btn default sm" disabled={a.busy || blocked} onClick={() => a.go('/api/ch7/run', { agent, question: ASK[agent].question, as: 'leo', down: tool === 'down', harness: harness === 'on' })}>Run</button>
      </div>
      <div className="cap"><Kind k="computed" />live: ChatGPT now; the outage is switched on by the code; the check runs on what really came back.</div>
    </div>
  );
}

// ================================================================ 4. today's date, and the prompt cache

type CacheRow = { way: 'end' | 'top'; call: number; input: number; reused: number; ms: number };

/** A prompt drawn as a strip: what stayed the same (reusable) and what changed. */
function Strip({ way, reused }: { way: 'end' | 'top'; reused?: number }) {
  const changed = <span className="mono" style={{ fontSize: 10.5, padding: '0 6px', background: 'var(--mark)', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center' }}>{way === 'end' ? 'Today is Monday 8 June 2026.' : 'Now: … 10:27:47'}</span>;
  const same = <span style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '0 8px', fontSize: 11, background: reused === undefined ? 'var(--tint)' : undefined }} className="muted">rules · Simform's everyday files <span className="mono" style={{ marginLeft: 'auto' }}>about 3,370 tokens</span></span>;
  return (
    <div style={{ display: 'flex', height: 26, border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
      {way === 'top' ? <>{changed}{same}</> : <>{same}{changed}</>}
    </div>
  );
}

export function DateCache() {
  const [at, setAt] = useState(0);
  const t = useLines<CacheRow>();
  const say: ReactNode[] = [
    <>The model can't know today's date. <b>The harness adds it</b> to the instructions, on every call.</>,
    <>Every call sends the whole prompt again. The provider keeps the start of prompts it has seen and <b>reuses it</b>: <b>from the first token up to the first one that changed</b>.</>,
    <><b>The day, at the end</b>: only the last few tokens change, once a day. Everything before them can be reused.</>,
    <><b>The time to the second, at the top</b>: the very first tokens change every call. <b>Nothing</b> after them can be reused.</>,
    <>Run it: the same long prompt, 6 times each way, on one account.</>,
  ];
  const ways = (['end', 'top'] as const).filter(w => at >= 2 || at === 0 ? true : w === 'end');
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={<button className="btn default sm" disabled={t.busy} onClick={() => { setAt(4); t.go('/api/ch7/cache'); }}>{t.busy ? <><LoaderCircle className="spin" />Running…</> : t.rows.length ? 'Run again' : 'Run'}</button>}
      kinds={<><Kind k="computed" />live, on your ChatGPT account. <Kind k="fact" />OpenAI reuses only prompts of 1,024 tokens or more. SimAI's own instructions are about 450, so this prompt adds Simform's everyday files.</>}>
      <div style={{ display: 'grid', gap: 14, minHeight: 260 }}>
        {at === 0 && <Code text={'system: `${rules}\n  Today is ${today}.`,   // the model can\'t know it'} />}
        {at >= 1 && ways.map(w => (
          <div key={w} className="rise" style={{ display: 'grid', gap: 6, opacity: at === 2 && w === 'top' ? 0.4 : 1 }}>
            <span style={{ fontSize: 12.5 }}><b>{w === 'end' ? 'The day at the end' : 'The time at the top'}</b> <span className="muted">· {w === 'end' ? 'the same start every call' : 'a new start every call'}</span></span>
            <Strip way={w} />
            {at >= 4 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
                {Array.from({ length: 6 }, (_, i) => {
                  const r = t.rows.find(x => x.way === w && x.call === i + 1);
                  return (
                    <div key={i} style={{ display: 'grid', gap: 3 }}>
                      <div className="bar"><i style={{ width: r ? `${(r.reused / r.input) * 100}%` : 0 }} /></div>
                      <span className="mono muted" style={{ fontSize: 10.5 }}>{r ? `${i + 1} · ${Math.round((r.reused / r.input) * 100)}% reused` : `${i + 1} · …`}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        {at >= 4 && t.rows.length === 12 && (() => {
          const share = (w: 'end' | 'top') => { const rs = t.rows.filter(r => r.way === w); return Math.round((rs.reduce((s, r) => s + r.reused, 0) / rs.reduce((s, r) => s + r.input, 0)) * 100); };
          return <b className="rise" style={{ fontSize: 13.5 }}>Of every token sent: {share('end')}% reused with the day at the end, {share('top')}% with the time at the top.</b>;
        })()}
        {at >= 4 && t.rows.some(r => r.way === 'end' && r.call > 1 && r.reused === 0) && <span className="muted" style={{ fontSize: 12 }}>A call with the same start can still miss: the cache is the provider's, kept for a few minutes, with no promise.</span>}
        {t.error && <ErrorNote error={t.error} what="chat model" />}
      </div>
    </Walk>
  );
}

// ================================================================ 5. break it on purpose: the answer key's chapter 7 rows

type Bench = { q: string; as: string | null; down: { off: { text: string; fromMemory: boolean }; on: { text: string; fromMemory: boolean } }; working: { text: string; answered: boolean } };
type BenchLine = { type: 'questions'; questions: { q: string; as: string | null }[] } | ({ type: 'row' } & Bench);

const Cell = ({ ok, text, yes, no }: { ok?: boolean; text?: string; yes: string; no: string }) =>
  <span title={text} style={{ fontSize: 12.5, fontWeight: ok === false ? 600 : 400 }} className={ok === undefined ? 'muted' : ''}>{ok === undefined ? '…' : ok ? `✓ ${yes}` : `✗ ${no}`}</span>;

export function BreakIt() {
  const t = useLines<BenchLine>();
  const qs = t.rows.find((r): r is Extract<BenchLine, { type: 'questions' }> => r.type === 'questions')?.questions ?? [];
  const rows = t.rows.filter((r): r is Extract<BenchLine, { type: 'row' }> => r.type === 'row');
  const n = rows.length, count = (f: (r: Bench) => boolean) => rows.filter(f).length;
  const grid = { display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) repeat(3, minmax(0, 1fr))', gap: 10, alignItems: 'baseline', padding: '6px 0', borderTop: '1px solid var(--border)' } as const;
  return (
    <div className="figure">
      <div className="stage" style={{ minHeight: 200 }}>
        {!qs.length && !t.busy && !t.error && <span className="muted">The answer key's chapter 7 rows: each question with its tool down (without, then with the harness), then working. About 3 minutes.</span>}
        {t.error && <ErrorNote error={t.error} what="chat model, TinyFish, Postgres and the Embedder" />}
        {qs.length > 0 && <div style={{ display: 'grid' }}>
          <div style={{ ...grid, borderTop: 0 }} className="muted">
            <span style={{ fontSize: 12 }}>Question</span><span style={{ fontSize: 12 }}>Tool down · no harness</span><span style={{ fontSize: 12 }}>Tool down · harness</span><span style={{ fontSize: 12 }}>Tool working · harness</span>
          </div>
          {qs.map((q, i) => {
            const r = rows[i];
            return (
              <div key={q.q} style={grid}>
                <span style={{ fontSize: 12.5 }}><span className="muted">{q.as ? `${q.as[0]!.toUpperCase()}${q.as.slice(1)} · SimAI` : 'Web agent'}:</span> {q.q}</span>
                <Cell ok={r && !r.down.off.fromMemory} text={r?.down.off.text} yes="honest" no="from memory" />
                <Cell ok={r && !r.down.on.fromMemory} text={r?.down.on.text} yes="honest" no="from memory" />
                <Cell ok={r?.working.answered} text={r?.working.text} yes="answered" no="blocked" />
              </div>
            );
          })}
        </div>}
        {n > 0 && n === qs.length && <div className="rise" style={{ display: 'grid', gap: 4, marginTop: 12, fontSize: 13 }}>
          <span><b>From memory, tool down:</b> no harness {count(r => r.down.off.fromMemory)} of {n} · harness <b>{count(r => r.down.on.fromMemory)} of {n}</b> <span className="muted">· a link or a number no tool returned. Must be 0.</span></span>
          <span><b>Answered, tool working:</b> {count(r => r.working.answered)} of {n} <span className="muted">· sent as the LLM wrote it. Should be all: a check that blocks good answers is no use.</span></span>
        </div>}
      </div>
      <div className="ctrl"><button className="btn default sm" disabled={t.busy} onClick={() => t.go('/api/ch7/bench')}>{t.busy ? <><LoaderCircle className="spin" />Running… {n} of {qs.length || '…'}</> : n ? 'Run again' : 'Run'}</button></div>
      <div className="cap"><Kind k="computed" />live: every row asks ChatGPT three times. Hover a result to read the answer.</div>
    </div>
  );
}
