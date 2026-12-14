// Chapter 2: what an LLM is, what it gets wrong on its own, and the fix. Four short walks (Next ›), one idea each.
//   1. Be the LLM: it guesses the next word, likely rather than true.
//   2. It never read Simform's files: it learned public text, kept only numbers, then froze.
//   3. Only so much fits: the context window, filled by the re-sent chat and the files.
//   4. Look it up, then answer: RAG.
// No model needed: they run lib/tiny.ts, lib/limits.ts and lib/prompt.ts in your browser, the same code the step files run.
import { Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ALL_TOKENS, estimate, FILES, LEO_CHAT, PAGES, runChat, WINDOWS } from '../../../lib/limits.ts';
import { buildPrompt, SYSTEM } from '../../../lib/prompt.ts';
import { generate, nextOptions, sample, TINY_WEB, trainNgram } from '../../../lib/tiny.ts';
import { Bar, Kind, Seg, Walk } from './kit.tsx';

const fmt = (n: number) => Math.round(n).toLocaleString('en');
const QUESTION = 'How many vacation days do I get?';
const Bubble = ({ children, bot, big }: { children: ReactNode; bot?: boolean; big?: boolean }) => (
  <div className="doc" style={{ fontSize: big ? 15 : 13, padding: big ? '8px 12px' : '6px 10px', justifySelf: bot ? 'start' : 'end', maxWidth: '90%',
    ...(bot ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>
);
function useEvery(on: boolean, ms: number, tick: () => void) {
  const f = useRef(tick); f.current = tick;
  useEffect(() => { if (!on) return; const id = setInterval(() => f.current(), ms); return () => clearInterval(id); }, [on, ms]);
}

// ================================================================ 1 · Be the LLM: guess the next word, again and again
export function NextWord() {
  const [at, setAt] = useState(0);
  const [written, setWritten] = useState<string[]>([]);
  const [auto, setAuto] = useState(false);
  const options = nextOptions(written), done = options.length === 0;
  const add = (w: string) => setWritten(x => [...x, w]);
  useEvery(auto && !done, 420, () => setWritten(x => { const o = nextOptions(x); return o.length ? [...x, o[sample(o.map(y => y.p), Math.random)]!.word] : x; }));
  useEffect(() => { if (done) setAuto(false); }, [done]);
  const restart = () => { setAuto(false); setWritten([]); };
  // Wrong whenever it isn't Simform's “25 days”: a 20, or weeks instead of days.
  const wrong = written.includes('20') || written.includes('weeks'), amount = written.find(w => /^\d+$/.test(w)), unit = written.find(w => w === 'days' || w === 'weeks');
  const say = [
    <>An LLM does <b>one</b> thing: read the text so far, and guess the <b>next word</b>. Every candidate gets a <b>chance</b>.</>,
    <>Your turn: <b>click</b> a word to add it. Then it guesses again, from the longer text.</>,
    <>Or press <b>Let it write</b>. It picks by itself, one word at a time: likelier words win more often, but not always.</>,
    <>It picks what <b>sounds likely</b>, not what's <b>true</b>. To it, “20 days” sounds just as fine as “25”.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={<>
        <button className="btn default sm" onClick={() => { if (done) setWritten([]); setAuto(true); }} disabled={auto}><Play />Let it write</button>
        <button className="btn outline sm" onClick={restart} disabled={!written.length}><RotateCcw />Start over</button>
      </>}
      kinds={<><Kind k="illustration" />the candidates and their chances, picked by hand. A real model gives a chance to every token it knows, about 150,000.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 22, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 10 }}>
          <Bubble big>{QUESTION}</Bubble>
          <Bubble big bot>{written.map((w, i) => <span key={i} className={i === written.length - 1 ? 'rise' : ''} style={{ display: 'inline-block', whiteSpace: 'pre' }}>{w === '.' ? '.' : (i ? ' ' : '') + w}</span>)}
              {!done && <span className="mono" style={{ opacity: 0.7 }}>{written.length ? ' ▍' : '▍'}</span>}</Bubble>
          {done && <span className="rise" style={{ fontSize: 13 }}>
            {at === 3 ? (wrong ? <>It wrote <b>{amount} {unit}</b>. Simform gives <b>25 days</b>. It sounded right, so it wrote it.</> : <>This time it wrote 25 days. <b>Start over</b> and <b>Let it write</b> again: sometimes it writes 20.</>)
              : <>Done: it reached a full stop. That whole answer was <b>{written.length}</b> guesses in a row.</>}
          </span>}
        </div>
        <div style={{ display: 'grid', gap: 7 }}>
          <span className="tag" style={{ justifySelf: 'start' }}>{done ? 'finished' : 'next word?'}</span>
          {options.map(o => <button key={o.word} onClick={() => !auto && add(o.word)} disabled={auto}
            style={{ all: 'unset', cursor: auto ? 'default' : 'pointer', display: 'grid', gridTemplateColumns: '78px 1fr 40px', gap: 8, alignItems: 'center', fontSize: 13 }}>
            <span className="tok" style={{ fontSize: 14, textAlign: 'center' }}>{o.word}</span><Bar value={o.p} /><span className="mono muted">{Math.round(o.p * 100)}%</span>
          </button>)}
          {!done && !auto && <span className="muted" style={{ fontSize: 12 }}>Click a word to add it.</span>}
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ 2 · It never read Simform's files: public text, kept as numbers, frozen
const TINY_SAYS = generate(trainNgram(TINY_WEB), 'At Simform, full-time staff get').join(' ').replace(' .', '.');

export function Cutoff() {
  const [at, setAt] = useState(0);
  const say = [
    <>It learned by reading <b>public</b> text, up to a date, and kept only <b>numbers</b> (its weights), not the text. Simform's files are <b>private</b>: it never saw them.</>,
    <>Ask about Simform anyway and it still answers, sure of itself, with no page to point at. A made-up answer like this is a <b>hallucination</b>.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />the timeline. <Kind k="computed" />the guess: a tiny model trained in your browser on made-up companies' rules.</>}>
      <svg viewBox="0 0 640 120" style={{ maxWidth: 640 }}>
        <rect x={10} y={20} width={380} height={30} rx={6} fill="var(--foreground)" opacity={0.75} />
        <text x={200} y={40} textAnchor="middle" fontSize={13} fill="var(--background)">public web, books, code: what it learned</text>
        <line x1={392} y1={8} x2={392} y2={112} stroke="var(--foreground)" strokeDasharray="4 3" />
        <text x={400} y={18} fontSize={12} fontWeight={600} fill="var(--foreground)">frozen here</text>
        <rect x={410} y={70} width={220} height={30} rx={6} fill="none" stroke="var(--foreground)" strokeWidth={1.5} strokeDasharray="5 3" />
        <text x={520} y={90} textAnchor="middle" fontSize={13} fill="var(--foreground)">Simform's private files</text>
      </svg>
      {at === 1 && <div className="rise" style={{ display: 'grid', gap: 8, maxWidth: 520 }}>
        <Bubble>{QUESTION}</Bubble>
        <Bubble bot>At Simform, full-time staff get {TINY_SAYS.replace(/^.*get /, '')}</Bubble>
        <span style={{ fontSize: 13 }}>✗ Simform's handbook says <b>25 days</b>. It wrote what most companies it read about give.</span>
      </div>}
    </Walk>
  );
}

// ================================================================ 3 · The context window: only so much fits in one request
const WINDOW = WINDOWS[1]!; // Qwen3-0.6B as this course starts it: 4,096 tokens
const CHAT = runChat(true).map((t, i) => estimate(LEO_CHAT[i]! + t.reply));
const CHAT_TOKENS = CHAT.reduce((a, b) => a + b, 0);
/** Some of Simform's files that overfill the window by just enough that the app must cut Leo's first message, and only that.
 *  (Subset sum over the real file sizes: the total must land between `low` and `high`.) */
const SOME = (() => {
  const high = WINDOW.tokens - (CHAT_TOKENS - CHAT[0]!), low = WINDOW.tokens - CHAT_TOKENS + 1;
  const from = new Map<number, number>([[0, -1]]); // reachable sum → index of the last file added
  FILES.forEach((f, i) => { for (const sum of [...from.keys()]) if (sum + f.tokens <= high && !from.has(sum + f.tokens)) from.set(sum + f.tokens, i); });
  const best = Math.max(...[...from.keys()].filter(x => x >= low));
  let k = 0; for (let x = best; x > 0; x -= FILES[from.get(x)!]!.tokens) k++;
  return { k, tokens: best };
})();

export function WindowViz() {
  const [at, setAt] = useState(0);
  const files = [0, SOME.tokens, ALL_TOKENS][at]!;
  const total = CHAT_TOKENS + files, scale = Math.max(WINDOW.tokens, total) * 1.02;
  const nameCut = at === 1, wontFit = at === 2;
  const say = [
    <>It remembers <b>nothing</b> between messages, so the app sends the <b>whole chat</b> every time. All of it must fit in its <b>context window</b>. Leo's chat fits easily.</>,
    <>Add {SOME.k} of Simform's files and it's full. The app <b>cuts the oldest messages</b>, and “Hi, I'm Leo” is gone.</>,
    <>All {FILES.length} files are bigger than the whole window. They <b>don't fit at all</b>.</>,
  ];
  const pct = (n: number) => `${(n / scale) * 100}%`;
  return (
    <Walk say={say} at={at} onAt={setAt}
      kinds={<><Kind k="fact" />the window: Qwen3-0.6B as this course runs it. <Kind k="computed" />sizes of Simform's real files.</>}>
      <div style={{ position: 'relative', height: 64, marginTop: 8 }}>
        <div style={{ position: 'absolute', left: 0, top: 18, height: 34, width: pct(CHAT[0]!), minWidth: 14, background: 'var(--foreground)', opacity: nameCut ? 0.12 : 0.9, borderRadius: '6px 0 0 6px', transition: 'all .4s' }} title="Leo's first message" />
        <div style={{ position: 'absolute', left: pct(CHAT[0]!), top: 18, height: 34, width: pct(CHAT_TOKENS - CHAT[0]!), background: 'var(--foreground)', opacity: 0.6 }} />
        <div style={{ position: 'absolute', left: pct(CHAT_TOKENS), top: 18, height: 34, width: pct(files), background: 'repeating-linear-gradient(90deg, var(--muted-foreground) 0 10px, var(--border-strong) 10px 12px)', transition: 'width .5s' }} />
        <div style={{ position: 'absolute', left: 0, top: 10, height: 50, width: pct(WINDOW.tokens), border: '2px solid var(--foreground)', borderRadius: 8 }} />
        <span className="tag" style={{ position: 'absolute', left: 0, top: -8 }}>the window · {fmt(WINDOW.tokens)} tokens</span>
      </div>
      <div style={{ display: 'flex', gap: 18, fontSize: 13, marginTop: 10, flexWrap: 'wrap' }}>
        <span><b style={{ opacity: nameCut ? 0.3 : 1 }}>■</b> “Hi, I'm Leo” {nameCut && <b>cut ✗</b>}</span>
        <span><b style={{ opacity: 0.6 }}>■</b> rest of the chat</span>
        {at > 0 && <span><b className="muted">■</b> {at === 1 ? `${SOME.k} files` : `all ${FILES.length} files`}: ≈{fmt(files)} tokens</span>}
        {wontFit && <b>✗ {(total / WINDOW.tokens).toFixed(1)}× too big</b>}
      </div>
    </Walk>
  );
}

// ================================================================ 4 · RAG: retrieve the page, add it to the prompt, generate
const ANSWERS = [
  'Full-time staff get 25 days of annual leave a year, plus public holidays [1].',
  'Since 1 March 2026, the primary caregiver gets 20 weeks of fully paid leave; the second parent gets 6 weeks [1].',
  "Tell your manager before 10:00 on the first day. From the fourth day in a row, you need a doctor's note [1].",
];

export function OpenBook() {
  const [at, setAt] = useState(0);
  const [q, setQ] = useState('0');
  const { question, source } = PAGES[Number(q)]!;
  const tokens = estimate(SYSTEM + buildPrompt(question, [source]));
  const file = useMemo(() => Math.max(0, FILES.findIndex(f => f.title === source.title)), [source]);
  const say = [
    <><b>① Retrieve:</b> find the one page in Simform's files that answers the question.</>,
    <><b>② Augment:</b> put that page in the prompt, with the question. ≈{fmt(tokens)} tokens, not ≈{fmt(ALL_TOKENS)}.</>,
    <><b>③ Generate:</b> the model answers <b>from the page</b>, and points to it: [1]. Retrieve, augment, generate: <b>RAG</b>. Try another question.</>,
  ];
  const col = (i: number) => ({ opacity: at >= i ? 1 : 0.2, transition: 'opacity .3s' });
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={<Seg value={q} onChange={setQ} options={PAGES.map((p, j) => [String(j), p.question.length > 30 ? `${p.question.slice(0, 28)}…` : p.question] as [string, string])} />}
      kinds={<><Kind k="computed" />the real page and prompt size. <Kind k="illustration" />the answer: what the prompt asks a model to write.</>}>
      <Bubble>{question}</Bubble>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginTop: 12, alignItems: 'start' }}>
        <div className={`card ${at === 0 ? 'on' : ''}`} style={{ display: 'grid', gap: 8, ...col(0) }}>
          <span className="tag">① retrieve</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>{FILES.map((f, j) => <i key={j} title={f.title} style={{ width: 10, height: 13, borderRadius: 2, border: '1px solid var(--border-strong)', background: j === file ? 'var(--foreground)' : 'transparent' }} />)}</div>
          <b style={{ fontSize: 12 }}>{source.heading}</b>
        </div>
        <div className={`card ${at === 1 ? 'on' : ''}`} style={{ display: 'grid', gap: 6, fontSize: 12, ...col(1) }}>
          <span className="tag">② the prompt · ≈{fmt(tokens)} tokens</span>
          <div className="muted">Rules: answer only from the sources, cite them.</div>
          <div><b>[1]</b> {source.content.slice(0, 110)}…</div>
          <div><b>Question:</b> {question}</div>
        </div>
        <div className={`card ${at === 2 ? 'on' : ''}`} style={{ display: 'grid', gap: 8, ...col(2) }}>
          <span className="tag">③ the answer</span>
          <Bubble bot>{ANSWERS[Number(q)]}</Bubble>
        </div>
      </div>
    </Walk>
  );
}
