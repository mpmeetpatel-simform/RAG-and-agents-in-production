// Chapter 6: agents. One question runs through it: Sam asks “Who on my team is off next week? Does it clash with the release?”
//   agent-code      what an agent is: the AI SDK code, built up one piece at a time (an LLM, instructions, tools, a loop)
//   the-loop        how an LLM that only writes text can search: tools, a request, your code runs it, again (illustration)
//   web-agent       the smallest agent, live: an LLM, a web search (TinyFish), a loop
//   sams-question   SimAI v3 runs one search as Sam: the 5 pages, the 7 a full answer needs, the answer (live)
//   sams-agent      the same agent on Simform's files, then a real run as Sam, one search at a time
//   agentic-rag     SimAI v3 vs v4 on Sam's question, as Sam or as Aman (live)
import { useState, type ReactNode } from 'react';
import { highlightLines } from '../highlight.ts';
import { Needed, Timeline, useAgent, useInfo6, type Page } from '../pg6.tsx';
import { ErrorNote, Kind, Seg, Walk } from './kit.tsx';

export const Bubble = ({ children, bot }: { children: ReactNode; bot?: boolean }) =>
  <div className="doc rise" style={{ fontSize: 13.5, padding: '7px 12px', justifySelf: bot ? 'start' : 'end', maxWidth: '90%', ...(bot ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;
export const Label = ({ children }: { children: ReactNode }) => <span className="tag" style={{ justifySelf: 'start' }}>{children}</span>;
const NOT_INDEXED = 'Postgres and the Embedder (and press Index in Playground → 7 · Agentic RAG)';

// ================================================================ 1. Sam asks: one search
export function SamsQuestion() {
  const { info } = useInfo6();
  const a = useAgent();
  const pages = (a.run.code[0]?.show as Page[] | undefined) ?? null;
  const said = a.run.turns[0]?.text;
  const found = pages ? new Set(pages.flatMap(p => p.covers ?? [])).size : 0;
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 20, minHeight: 240 }}>
        <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
          <Label>Sam asks SimAI v3</Label>
          {(a.busy || pages) && <Bubble>{info?.question}</Bubble>}
          {said && <Bubble bot>{said}</Bubble>}
          {a.busy && pages && !said && <span className="muted">writing…</span>}
          {!pages && !a.busy && !a.run.error && <span className="muted">Sam runs Engineering. Today is {info?.today ?? '…'}. The release is in the files; so is everyone's leave.</span>}
          {a.run.error && <ErrorNote error={a.run.error} what={NOT_INDEXED} />}
        </div>
        <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
          <Label>The 5 pages SimAI read</Label>
          {pages?.map((p, i) => <div key={i} className="card rise" style={{ padding: '5px 10px', fontSize: 12.5, animationDelay: `${i * 60}ms`, ...(p.covers?.length ? { borderColor: 'var(--foreground)', fontWeight: 600 } : {}) }}>
            {p.title} <span className="muted" style={{ fontWeight: 400 }}>› {p.heading.split(' › ').at(-1)}</span></div>)}
          {pages && info && <div style={{ marginTop: 8 }}><Needed needed={info.needed} run={a.run} /></div>}
          {pages && <b style={{ fontSize: 13.5 }}>{found} of {info?.needed.length} needed pages came back.</b>}
        </div>
      </div>
      <div className="ctrl"><button className="btn default sm" onClick={() => a.go('/api/ch6/rag', { question: info?.question, as: 'sam', mode: 'one' })} disabled={a.busy || !info}>{pages ? 'Ask again' : 'Ask'}</button></div>
      <div className="cap"><Kind k="computed" />live: the real search, as Sam, and ChatGPT's answer now.</div>
    </div>
  );
}

// ================================================================ 2. the loop: how an LLM that writes text can search
type Line = { who: 'You' | 'LLM' | 'Your code'; text: ReactNode; mono?: boolean };
const LOOP: Line[] = [
  { who: 'You', text: 'What is the newest Node.js LTS?' },
  { who: 'LLM', text: 'web_search({ query: "Node.js latest LTS" })', mono: true },
  { who: 'Your code', text: '5 results: titles, links, snippets (nodejs.org, endoflife.date, …)' },
  { who: 'LLM', text: 'read_page({ url: "https://nodejs.org/en/about/previous-releases" })', mono: true },
  { who: 'Your code', text: 'the page’s text, about 1,000 words' },
  { who: 'LLM', text: '“The newest LTS is … supported until … [nodejs.org]”' },
];
const SHOWN = [1, 1, 2, 3, 4, 5, 6]; // how many lines of the conversation each step shows

export function TheLoop() {
  const [at, setAt] = useState(0);
  const say: ReactNode[] = [
    <>Ask an LLM something new. Alone, it can only answer from what it learned, and that <b>stopped at its cutoff</b> (chapter 2).</>,
    <>Before the question, <b>tell it about a tool</b>: a name, what it does, what to fill in. The tool itself is your code.</>,
    <>Now it may reply with a <b>request</b> instead of an answer. A request is just text: <b>the LLM runs nothing.</b></>,
    <><b>Your code</b> sees the request, runs the search, and <b>adds the results</b> to the conversation.</>,
    <>The LLM is asked <b>again, with the whole conversation</b> (it remembers nothing, chapter 2). It may ask for <b>another tool</b> this time: read the page the search found…</>,
    <>…your code runs that too, and adds it…</>,
    <>…until it <b>answers</b>. An LLM in a loop, <b>choosing its next step</b> until it's done: that's an <b>agent</b>.</>,
  ];
  const lines = LOOP.slice(0, SHOWN[at]);
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />the shape of a real run, shortened. The web agent below runs it for real.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.5fr)', gap: 18, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 6 }}>
          <Label>What the LLM is told first</Label>
          <div className="card" style={{ fontSize: 12.5, display: 'grid', gap: 4, opacity: at >= 1 ? 1 : 0.35 }}>
            <span className="muted">Instructions: answer from the tools' results, with links.</span>
            {at >= 1 ? <>
              <span className="rise"><b className="mono">web_search</b> · Search the web. Top 5 results. <span className="muted">Fill in: query</span></span>
              <span className="rise"><b className="mono">read_page</b> · Read one web page. <span className="muted">Fill in: url</span></span>
            </> : <span className="muted">No tools.</span>}
          </div>
          {at >= 4 && <span className="rise" style={{ fontSize: 12.5 }}>Each round: the LLM is sent <b>everything so far</b>, so the conversation grows: {lines.length} messages now.</span>}
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          <Label>The conversation</Label>
          {lines.map((l, i) => (
            <div key={i} className="rise" style={{ display: 'grid', gridTemplateColumns: '70px minmax(0, 1fr)', gap: 8, fontSize: 12.5, alignItems: 'baseline' }}>
              <span className="muted">{l.who}</span>
              <span className={l.mono ? 'mono' : ''} style={{ fontWeight: i === lines.length - 1 ? 600 : 400, wordBreak: 'break-word' }}>{l.text}</span>
            </div>
          ))}
          {at === 0 && <div className="rise" style={{ display: 'grid', gridTemplateColumns: '70px minmax(0, 1fr)', gap: 8, fontSize: 12.5 }}><span className="muted">LLM</span><span>“The newest one I know of is …” <b>✗ maybe out of date</b></span></div>}
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ 3. the web agent, live
const WEB = ['What is the newest Node.js LTS version, and until when is it supported?', 'What changed in the latest PostgreSQL release?'];

export function WebAgent() {
  const { info } = useInfo6();
  const a = useAgent();
  const [q, setQ] = useState(WEB[0]!);
  return (
    <div className="figure">
      <div className="stage" style={{ minHeight: 200 }}>
        {info && !info.searchKey ? <p className="muted" style={{ margin: 0 }}>This visual searches the web with TinyFish. Open <b>Setup → Web search → TinyFish</b> and paste a key (free), then press Run.</p>
          : a.run.start || a.busy ? <Timeline run={a.run} busy={a.busy} compact />
          : <span className="muted">Press Run. Each row is one time the LLM is asked: what it asked for, and what your code brought back.</span>}
      </div>
      <div className="ctrl">
        <Seg value={q} onChange={setQ} options={WEB.map(x => [x, x.split(',')[0]!.replace(/\?$/, '')] as [string, string])} />
        <button className="btn default sm" onClick={() => a.go('/api/ch6/web', { question: q, maxSteps: 6 })} disabled={a.busy || !info?.searchKey}>Run</button>
      </div>
      <div className="cap"><Kind k="computed" />live: ChatGPT decides, TinyFish searches, now. Every run can go differently.</div>
    </div>
  );
}

// ================================================================ 4. agentic RAG: Sam's question, both ways
export function AgenticRag() {
  const { info } = useInfo6();
  const a = useAgent();
  const [mode, setMode] = useState<'one' | 'agent'>('agent');
  const [who, setWho] = useState<'sam' | 'aman'>('sam');
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.7fr) minmax(0, 1fr)', gap: 20, minHeight: 240 }}>
        <div style={{ minWidth: 0 }}>
          {a.run.error ? <ErrorNote error={a.run.error} what={NOT_INDEXED} />
            : a.run.start || a.busy ? <Timeline run={a.run} busy={a.busy} compact />
            : <span className="muted">{who === 'sam' ? 'Sam' : 'Aman'} asks: “{info?.question}” Press Run.</span>}
        </div>
        <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
          {info && <Needed needed={info.needed} run={a.run} />}
          <span className="muted" style={{ fontSize: 12 }}>{who === 'aman' ? 'Aman has no manager key: the leave list never comes back to his searches.' : 'Sam is a manager: his key opens PeopleHub’s leave list.'}</span>
        </div>
      </div>
      <div className="ctrl">
        <Seg value={mode} onChange={setMode} options={[['one', 'SimAI v3 · one search'], ['agent', 'SimAI v4 · the agent']]} />
        <Seg value={who} onChange={setWho} options={[['sam', 'Sam asks'], ['aman', 'Aman asks']]} />
        <button className="btn default sm" onClick={() => a.go('/api/ch6/rag', { question: info?.question, as: who, mode, maxSteps: 6 })} disabled={a.busy || !info?.chunks}>Run</button>
      </div>
      <div className="cap"><Kind k="computed" />live: the real searches in Postgres as the person asking, and ChatGPT's choices and answer now.</div>
    </div>
  );
}

// ================================================================ code, one line at a time: lines of a later step are hidden, the newest are marked
// `before`: what the line says until its step (a line that gets swapped). `text` null: the line goes away at its step.
export type CodeLine = [step: number, text: string | null, before?: string];
export function GrowingCode({ lines, at }: { lines: CodeLine[]; at: number }) {
  const shown = lines.flatMap(([s, text, before]) => s <= at ? (text === null ? [] : [{ text, fresh: s === at && at > 0 }]) : before !== undefined ? [{ text: before, fresh: false }] : []);
  const html = highlightLines(shown.map(l => l.text).join('\n'), 'ts');
  return (
    <div className="code-view" style={{ fontSize: 11.5, padding: '10px 0' }}>
      {html.map((h, i) => <div key={`${at}-${i}`} className={shown[i]!.fresh ? 'rise' : ''}
        style={{ padding: '0 12px', minHeight: '1.6em', background: shown[i]!.fresh ? 'var(--mark)' : undefined }} dangerouslySetInnerHTML={{ __html: h }} />)}
    </div>
  );
}

// ================================================================ 0. what an agent is: the AI SDK code
const AGENT: CodeLine[] = [
  [0, 'const result = streamText({'],
  [0, '  model,                       // ChatGPT'],
  [1, '  system: `Search the web to answer. Link each fact.'],
  [1, '    Today is ${today}.`,        // it can\'t know the date'],
  [2, '  tools: {'],
  [2, '    web_search: tool({'],
  [2, "      description: 'Search the web. Top 5 results.',"],
  [2, '      inputSchema: z.object({ query: z.string() }),'],
  [2, '      execute: ({ query }) => searchWeb(query),'],
  [2, '    }),'],
  [3, '    read_page: tool({'],
  [3, "      description: 'Read one web page.',"],
  [3, '      inputSchema: z.object({ url: z.string() }),'],
  [3, '      execute: ({ url }) => readPage(url),'],
  [3, '    }),'],
  [2, '  },'],
  [4, '  stopWhen: isLoopFinished(),  // until it answers'],
  [0, "  prompt: 'Newest Node.js LTS?',"],
  [0, '});'],
];
const PARTS: [string, string, number][] = [ // name, what it is, the step that adds it
  ['An LLM', 'It reads text and writes text. Nothing more.', 0],
  ['Instructions', 'Its job, in plain words.', 1],
  ['Tools', 'What it may ask your code to do. One, or many.', 2],
  ['A loop', 'Ask it again with the results, until it answers.', 4],
];

export function AgentCode() {
  const [at, setAt] = useState(0);
  const say: ReactNode[] = [
    <>Start with <b>an LLM</b> and a question. Alone, it answers <b>from memory</b>, and its memory stopped at its cutoff.</>,
    <>Give it <b>instructions</b>: its job, in plain words, and <b>today's date</b>: the LLM can't know it, so “newest” would mean newest at its cutoff.</>,
    <>Give it <b>a tool</b>: a name, a description, what to fill in, and <b>your code that runs it</b>. The LLM reads the first three; it never sees the code.</>,
    <>Give it <b>more tools</b>. Now it <b>chooses</b>: it reads each description and asks for the one it needs, or none. Your code runs it… and <b>streamText stops there</b>: one step, no answer.</>,
    <><b>stopWhen</b>: ask the LLM again with each result, <b>until it stops asking</b> and answers. An LLM with instructions and tools, in a loop: <b>that's an agent.</b></>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="fact" />the AI SDK's streamText. Step 01 runs this code.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.2fr) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        <GrowingCode lines={AGENT} at={at} />
        <div style={{ display: 'grid', gap: 8 }}>
          <Label>An agent =</Label>
          {PARTS.map(([name, what, from], i) => (
            <div key={name} className="card" style={{ padding: '6px 10px', fontSize: 13, opacity: from <= at ? 1 : 0.3, transition: 'opacity .3s', ...(from <= at && (PARTS[i + 1]?.[2] ?? 99) > at ? { borderColor: 'var(--foreground)' } : {}) }}>
              <b>{i ? '+ ' : ''}{name}</b><div className="muted" style={{ fontSize: 12 }}>{what}</div>
            </div>
          ))}
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ 5. SimAI v4: the same agent on Simform's files, and a real run as Sam
const SIMAI: CodeLine[] = [ // the web agent above until step 1 and 2 swap its instructions and its tool
  [0, 'const result = streamText({'],
  [0, '  model,'],
  [1, "  system: `Answer only from Simform's files, with [n].", '  system: `Search the web to answer. Link each fact.'],
  [1, '    Work out which facts the answer needs.'],
  [1, '    Search for each on its own: one person per search.'],
  [0, '    Today is ${today}.`,'],
  [0, '  tools: {'],
  [2, '    search_files: tool({', '    web_search: tool({'],
  [2, "      description: \"Search Simform's files. Top 5 pages.\",", "      description: 'Search the web. Top 5 results.',"],
  [0, '      inputSchema: z.object({ query: z.string() }),'],
  [2, '      execute: ({ query }) =>', '      execute: ({ query }) => searchWeb(query),'],
  [2, '        searchFiles(query, keysOf(login)),  // chapter 5'],
  [0, '    }),'],
  [2, null, '    read_page: tool({ … }),'],
  [0, '  },'],
  [0, '  stopWhen: isLoopFinished(),'],
  [0, '  prompt: question,'],
  [0, '});'],
];
// One real run as Sam (4 searches, 10 s, on 14 December 2026). Each search: what the LLM wrote, and the 5 pages that came back (✓ = one the answer needs).
const RUN: { query: string; back: [string, boolean][] }[] = [
  { query: 'Sam Okafor team members', back: [['Who', false], ['Sam Okafor’s team', true], ['Who', false], ['Who do I contact in HR?', false], ['Who', false]] },
  { query: 'Ravi Kumar leave off next week vacation dates', back: [['Ravi Kumar', true], ['About this list', false], ['Ana Silva', true], ['Priya Shah', false], ['Release 4.2 › Date and owner', true]] },
  { query: 'Ana Silva leave annual leave June 2026', back: [['Ana Silva', true], ['Hana Sato', true], ['Marta Nowak', true], ['Priya Shah', false], ['Mia Jansen', false]] },
  { query: 'Jonas Weber approved leave June 2026', back: [['Jonas Weber', true], ['Mia Jansen', false], ['Marta Nowak', true], ['About this list', false], ['Leo Costa', false]] },
];
const FACTS = ['Who is on Sam’s team', 'Ravi’s leave', 'Ana’s leave', 'Jonas’s leave', 'Hana’s leave', 'Marta’s leave', 'When the release is, who owns it'];
const FOUND_AT = [1, 2, 2, 4, 3, 3, 2]; // after which search each fact first came back

export function SamsAgent() {
  const [at, setAt] = useState(0);
  const searches = Math.max(0, Math.min(at - 2, RUN.length)); // steps 3–6 show searches 1–4
  const say: ReactNode[] = [
    <>This is the web agent from above. SimAI v4 is <b>the same agent</b>: only the instructions and the tool change.</>,
    <>New <b>instructions</b>: first work out <b>which facts</b> the answer needs, then look up <b>one at a time</b>. A search brings back only 5 pages.</>,
    <>One tool instead of two: <b>search_files</b>, chapter 5's search. The LLM writes only the query. <b>The keys come from Sam's login</b>, so it can never search as someone else.</>,
    <>Sam asks. The LLM doesn't know who is on his team, so it <b>looks that up first</b>. Now it has five names.</>,
    <>Then <b>one name per search</b>. This one brought back more than it asked for: Ana's leave, and the release.</>,
    <>Next name. Hana's and Marta's leave come back too.</>,
    <>Jonas, the last one missing. <b>All 7 facts</b>, in 4 searches.</>,
    <>It asks for nothing more, so the loop ends: it <b>answers</b>, with the number of each page it used.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />the code is shortened from lib/agentic.ts. The searches are one real run as Sam. Every run can go differently: try it below.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.2fr) minmax(0, 1fr)', gap: 20, alignItems: 'start', minHeight: 300 }}>
        {at <= 2 ? <GrowingCode lines={SIMAI} at={at} /> : (
          <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <Bubble>Who on my team is off next week? Does it clash with the release?</Bubble>
            {RUN.slice(0, searches).map((r, i) => (
              <div key={i} className={i === searches - 1 && at < 7 ? 'rise' : ''} style={{ display: 'grid', gap: 4, opacity: i === searches - 1 || at === 7 ? 1 : 0.55 }}>
                <span className="mono" style={{ fontSize: 12 }}><span className="muted">{i + 1} ·</span> search_files(“{r.query}”)</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {r.back.map(([h, need], j) => <span key={j} className="card" style={{ padding: '1px 7px', fontSize: 11.5, ...(need ? { borderColor: 'var(--foreground)', fontWeight: 600 } : { color: 'var(--muted-foreground)' }) }}>{need ? '✓ ' : ''}{h}</span>)}
                </div>
              </div>
            ))}
            {at === 7 && <Bubble bot>Ravi Kumar is off Monday 15 to Friday 19 June, and Jonas Weber on Friday 19 June [6][14]. That clashes with release 4.2: it goes live Wednesday 17 June, and Ravi runs the rollout [10].</Bubble>}
          </div>
        )}
        <div style={{ display: 'grid', gap: 5, alignContent: 'start' }}>
          <Label>What the answer needs</Label>
          {FACTS.map((f, i) => {
            const got = searches >= FOUND_AT[i]!, fresh = got && searches === FOUND_AT[i] && at < 7;
            return <div key={f} style={{ fontSize: 12.5, display: 'flex', gap: 6, fontWeight: fresh ? 600 : 400, color: got ? undefined : 'var(--muted-foreground)' }}><span>{got ? '✓' : '○'}</span>{f}</div>;
          })}
          {at >= 3 && <b style={{ fontSize: 13, marginTop: 6 }}>{FOUND_AT.filter(n => searches >= n).length} of 7 · {searches} search{searches === 1 ? '' : 'es'}</b>}
        </div>
      </div>
    </Walk>
  );
}
