// Chapter 3: where an LLM behind a chat falls short, and the fix.
// Each visual is a short walk (Next ›): one idea per step, one line of text per step.
// No model needed: they run lib/limits.ts, lib/prompt.ts and lib/tiny.ts in the browser.
import { useMemo, useState, type ReactNode } from 'react';
import { ALL_TOKENS, estimate, FILES, LEO_CHAT, PAGES, runChat, WINDOWS } from '../../../lib/limits.ts';
import { buildPrompt, SYSTEM } from '../../../lib/prompt.ts';
import { generate, TINY_WEB, trainNgram } from '../../../lib/tiny.ts';
import { Kind, Seg, Walk } from './kit.tsx';

const fmt = (n: number) => Math.round(n).toLocaleString('en');
const Bubble = ({ children, bot, faded }: { children: ReactNode; bot?: boolean; faded?: boolean }) => (
  <div className="doc" style={{ fontSize: 13, padding: '6px 10px', justifySelf: bot ? 'start' : 'end', maxWidth: '90%', opacity: faded ? 0.25 : 1, transition: 'opacity .3s',
    ...(bot ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>
);

// ================================================================ 1 · It forgets: the model keeps nothing, the app re-sends the chat
export function Stateless() {
  const [at, setAt] = useState(0);
  const turns = runChat(at === 1), last = turns.at(-1)!;
  const sent = new Set(last.request.map(m => m.content));
  const say = [
    <>The model <b>remembers nothing</b> between messages. Send only the new one, and Leo's name is gone.</>,
    <>So chat apps <b>send the whole chat, every time</b>. Now the answer is right there.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="simulated" />a stand-in model that, like a real one, sees only what it's sent.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 18, alignItems: 'start' }}>
        <div className="card" style={{ display: 'grid', gap: 6 }}>
          <span className="tag">what the app sends the model</span>
          {turns.map((t, i) => [
            <Bubble key={`u${i}`} faded={!sent.has(LEO_CHAT[i]!)}>{LEO_CHAT[i]}</Bubble>,
            i < turns.length - 1 && <Bubble key={`b${i}`} bot faded={!sent.has(t.reply)}>{t.reply}</Bubble>,
          ])}
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          <span className="tag">the model replies</span>
          <Bubble bot>{last.reply}</Bubble>
          <span style={{ fontSize: 13 }}>{at === 0 ? '✗ it never saw “I’m Leo”' : '✓ the name was in what it was sent'}</span>
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ 2 · The context window: only so much fits in one request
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
    <>A model can read only so much at once: its <b>context window</b>. Leo's chat fits easily.</>,
    <>Add {SOME.k} of Simform's files and it's full. The app <b>cuts the oldest messages</b>, so Leo's name is gone again.</>,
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

// ================================================================ 3a · Answers from memory: the text is gone, only numbers are left
export function NotASearch() {
  const [at, setAt] = useState(0);
  const say = [
    <>Training: the model reads a huge amount of public text and turns it into <b>numbers</b> (its weights).</>,
    <>Then the text is <b>gone</b>. Answering is guessing from those numbers, not looking anything up.</>,
  ];
  const faded = at === 1 ? 0.25 : 1;
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />a sketch.</>}>
      <svg viewBox="0 0 640 170" style={{ maxWidth: 640 }}>
        <defs><marker id="nas-a" viewBox="0 0 10 10" refX={9} refY={5} markerWidth={7} markerHeight={7} orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="var(--foreground)" /></marker></defs>
        <text x={74} y={18} textAnchor="middle" fontSize={12} fill="var(--muted-foreground)">public text</text>
        {[0, 1, 2, 3, 4, 5].map(k => { const x = 14 + (k % 3) * 42, y = 28 + Math.floor(k / 3) * 54; return <g key={k} opacity={faded}>
          <rect x={x} y={y} width={34} height={44} rx={3} fill="var(--background)" stroke="var(--foreground)" />
          {[0, 1, 2, 3].map(l => <line key={l} x1={x + 6} x2={x + 28 - (l % 2) * 8} y1={y + 11 + l * 7} y2={y + 11 + l * 7} stroke="var(--muted-foreground)" />)}</g>; })}
        {at === 1 && <text x={74} y={160} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--foreground)">not kept</text>}
        <path d="M150 80 H 228" stroke="var(--foreground)" markerEnd="url(#nas-a)" />
        <text x={189} y={72} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">training</text>
        <rect x={238} y={34} width={144} height={92} rx={8} fill="none" stroke="var(--foreground)" strokeWidth={1.5} />
        {Array.from({ length: 30 }, (_, k) => <rect key={k} x={251 + (k % 6) * 20} y={46 + Math.floor(k / 6) * 14} width={14} height={8} rx={2} fill="var(--foreground)" opacity={0.2 + ((k * 37) % 10) / 14} />)}
        <text x={310} y={146} textAnchor="middle" fontSize={12} fill="var(--foreground)">weights: only numbers</text>
        {at === 1 && <g className="rise">
          <text x={310} y={20} textAnchor="middle" fontSize={13} fill="var(--foreground)">“How many vacation days?” →</text>
          <path d="M392 80 H 462" stroke="var(--foreground)" markerEnd="url(#nas-a)" />
          <rect x={472} y={56} width={160} height={48} rx={8} fill="var(--foreground)" />
          <text x={552} y={77} textAnchor="middle" fontSize={13} fill="var(--background)">a likely answer</text>
          <text x={552} y={94} textAnchor="middle" fontSize={11} fill="var(--background)" opacity={0.7}>no page to point at</text>
        </g>}
      </svg>
    </Walk>
  );
}

// ================================================================ 3c · Frozen and public: it never read Simform's files, and guesses anyway
const TINY_SAYS = generate(trainNgram(TINY_WEB), 'At Simform, the primary caregiver gets').join(' ').replace(' .', '.');

export function Cutoff() {
  const [at, setAt] = useState(0);
  const say = [
    <>It learned from <b>public</b> text up to a date, then froze. Simform's files are <b>private</b> and newer: it never saw them.</>,
    <>Ask about Simform anyway and it still answers, with a <b>guess</b> that sounds sure.</>,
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
        <Bubble>How long is parental leave at Simform?</Bubble>
        <Bubble bot>At Simform, the primary caregiver gets {TINY_SAYS.replace(/^.*gets /, '')}</Bubble>
        <span style={{ fontSize: 13 }}>✗ Simform gives <b>20 weeks</b> since 1 March 2026.</span>
      </div>}
    </Walk>
  );
}

// ================================================================ 4 · Three ways to give it Simform's knowledge
const NEEDS = ["Knows Simform's facts", 'Updated the same day', 'Fits, and stays cheap'];
const OPTIONS: { name: string; how: string; v: [boolean, string][] }[] = [
  { name: 'Fine-tune', how: "train it more on Simform's files", v: [[false, 'learns new facts unreliably'], [false, 'train again on every change'], [true, 'cheap to ask, costly to train']] },
  { name: 'Paste everything', how: 'all files in every question', v: [[true, "they're in the prompt"], [true, 'paste the new file'], [false, "doesn't fit; pays for every file"]] },
  { name: 'Look it up', how: 'send only the page that answers', v: [[true, 'from the page'], [true, 'swap the page'], [true, 'one page per question']] },
];

export function Needs() {
  const [at, setAt] = useState(0);
  const say = [
    <><b>Fine-tune</b> (train the model more, on your own text): good for tone and format, but a poor place to keep facts that change.</>,
    <><b>Paste everything:</b> right facts, but it doesn't fit, and every question pays for every file.</>,
    <><b>Look it up:</b> find the right page and send just that. It ticks every box. That's <b>RAG</b>.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="illustration" />a judgement, with the reason under each mark.</>}>
      <table style={{ width: '100%', tableLayout: 'fixed' }}>
        <colgroup><col style={{ width: 170 }} />{NEEDS.map(n => <col key={n} />)}</colgroup>
        <thead><tr><th />{NEEDS.map(n => <th key={n} style={{ textAlign: 'center', fontWeight: 500, fontSize: 12, whiteSpace: 'normal' }}>{n}</th>)}</tr></thead>
        <tbody>{OPTIONS.map((o, i) => (
          <tr key={o.name} className={i === at ? 'row-on' : ''} style={{ opacity: i <= at ? 1 : 0.1, transition: 'opacity .3s' }}>
            <td><b>{o.name}</b><div className="muted" style={{ fontSize: 11.5 }}>{o.how}</div></td>
            {o.v.map(([ok, why], j) => <td key={j} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 18 }}>{ok ? '✓' : '✗'}</div><div className="muted" style={{ fontSize: 11 }}>{why}</div>
            </td>)}
          </tr>))}</tbody>
      </table>
    </Walk>
  );
}

// ================================================================ 5 · RAG: retrieve the page, add it to the prompt, generate
const ANSWERS = [
  'Full-time staff get 25 days of annual leave a year, plus public holidays [1].',
  'Since 1 March 2026, the primary caregiver gets 20 weeks of fully paid leave; the second parent gets 6 weeks [1].',
  "Tell your manager before 10:00 on the first day. From the fourth day in a row, you need a doctor's note [1].",
];

export function OpenBook() {
  const [at, setAt] = useState(0);
  const [q, setQ] = useState('1');
  const { question, source } = PAGES[Number(q)]!;
  const tokens = estimate(SYSTEM + buildPrompt(question, [source]));
  const file = useMemo(() => Math.max(0, FILES.findIndex(f => f.title === source.title)), [source]);
  const say = [
    <><b>① Retrieve:</b> find the one page in Simform's files that answers the question.</>,
    <><b>② Augment:</b> put that page in the prompt, with the question. ≈{fmt(tokens)} tokens, not ≈{fmt(ALL_TOKENS)}.</>,
    <><b>③ Generate:</b> the model answers <b>from the page</b>, and points to it: [1]. Try another question.</>,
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
