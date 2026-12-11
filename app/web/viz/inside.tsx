// Chapter 2: what an LLM does inside.
// Each visual is a short walk (Next ›): one idea per step, one line of text per step.
// No model needed: they run lib/tiny.ts in the browser.
import { Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SIMFORM } from '../../../data/corpus.ts';
import { cosine, decode, encode, generate, LEAVE_ALONE, LEAVE_REFS, LEAVE_SENTENCES, leaveInContext, nextWords, seeded, TINY_WEB, trainBpe, trainNgram } from '../../../lib/tiny.ts';
import { Bar, Kind, Seg, Walk } from './kit.tsx';

/** A token chip: a leading space shows as a faint dot. */
const Piece = ({ t, on }: { t: string; on?: boolean }) =>
  <span className={`tok ${on ? 'on' : ''}`}>{t.startsWith(' ') ? <><span className="faint">·</span>{t.slice(1)}</> : t}</span>;
function useEvery(on: boolean, ms: number, tick: () => void) {
  const f = useRef(tick); f.current = tick;
  useEffect(() => { if (!on) return; const id = setInterval(() => f.current(), ms); return () => clearInterval(id); }, [on, ms]);
}
const Bubble = ({ children, dark }: { children: ReactNode; dark?: boolean }) =>
  <div className="doc" style={{ fontSize: 14, padding: '8px 12px', ...(dark ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;
const fmt = (n: number) => n.toLocaleString('en');
const Odds = ({ options, on }: { options: { token: string; p: number }[]; on: number }) => (
  <div style={{ display: 'grid', gap: 6, maxWidth: 380 }}>
    {options.map((o, i) => <div key={o.token} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 40px', gap: 8, alignItems: 'center', fontSize: 13 }}>
      <Piece t={o.token} on={i === on} /><Bar value={o.p} /><span className="mono muted">{Math.round(o.p * 100)}%</span></div>)}
  </div>
);

const QUESTION = 'How many days off do I get?';

// ================================================================ 2 · An LLM writes one token at a time
const SIMFORM_TEXT = SIMFORM.filter(d => d.md).map(d => d.md!.replace(/^#+ /gm, '')).join('\n');
let bpeCache: ReturnType<typeof trainBpe> | null = null;
/** A real tokenizer (byte-pair encoding, 400 merges), trained in the browser on Simform's own text. */
const simformBpe = () => (bpeCache ??= trainBpe(SIMFORM_TEXT, 400));
const REPLY = 'You get 25 days of leave a year.';
/** ILLUSTRATION: the odds for the reply's first token. The tokens and their IDs are real (this tokenizer's). */
const FIRST: [string, number][] = [['You', 0.48], ['The', 0.22], ['Your', 0.14], ['Simform', 0.1], ['If', 0.06]];

export function LlmLoop() {
  const [at, setAt] = useState(0);
  const [n, setN] = useState(0);
  const reply = useMemo(() => encode(simformBpe(), REPLY), []);
  useEffect(() => setN(at === 1 ? 1 : 0), [at]);
  useEvery(at === 1 && n < reply.length, 450, () => setN(k => k + 1));
  const say = [
    <>An LLM does one thing: given the text so far, guess the <b>next token</b>. Here, the first word of its reply.</>,
    <>Add it to the text and guess again, <b>one token at a time</b>, until the answer is done.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at === 1 && <button className="btn outline sm" onClick={() => setN(1)}><Play />Replay</button>}
      kinds={<><Kind k="illustration" />the odds are made up.</>}>
      <div style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
        <div style={{ justifySelf: 'end' }}><Bubble>{QUESTION}</Bubble></div>
        <div style={{ justifySelf: 'start' }}><Bubble dark>{reply.slice(0, n).map((t, i) => <span key={i} className={i === n - 1 ? 'rise' : ''} style={{ display: 'inline-block', whiteSpace: 'pre' }}>{t.piece}</span>)}<span className="mono">{at === 0 ? '___' : '▍'}</span></Bubble></div>
        {at === 0 && <Odds options={FIRST.map(([token, p]) => ({ token, p }))} on={0} />}
      </div>
    </Walk>
  );
}

// ================================================================ 3 · The full lifecycle: text → IDs → vectors → layers → scores → ID → text, and again
const STAGES = ['Text', '① Encode', '② Vectors', '③ Layers', '④ Scores', '⑤ Pick', '⑥ Decode'];
/** ILLUSTRATION: how much the last token “?” looks at each token before it (it looks most at “days” and “off”). */
const LOOKS = [0.12, 0.06, 0.06, 0.32, 0.26, 0.04, 0.04, 0.1];
const COL = 62, LEFT = 92, CELLS = 6;

export function Inside() {
  const [at, setAt] = useState(0);
  const [n, setN] = useState(0);
  const bpe = simformBpe();
  const q = useMemo(() => encode(bpe, QUESTION), [bpe]);
  const reply = useMemo(() => encode(bpe, REPLY), [bpe]);
  const first = FIRST.map(([token, p]) => ({ token, p, id: bpe.vocab.indexOf(token) }));
  // ILLUSTRATION: a few numbers per token (real models: 1,024 in Qwen3-0.6B). After the layers, each mixes in the tokens before it.
  const vec = useMemo(() => q.map(t => { const r = seeded(t.id + 7); return Array.from({ length: CELLS }, () => r()); }), [q]);
  const mixed = vec.map((v, i) => v.map((x, j) => 0.4 * x + 0.6 * vec.slice(0, i + 1).reduce((s, w) => s + w[j]!, 0) / (i + 1)));
  useEffect(() => setN(at === 7 ? 1 : 0), [at]);
  useEvery(at === 7 && n < reply.length, 550, () => setN(k => k + 1));
  const last = q.length - 1, x = (i: number) => LEFT + i * COL + COL / 2, W = LEFT + q.length * COL + 8;
  const lit = (i: number) => at === 7 || i === at;
  const say = [
    <>Leo's question goes in as <b>text</b>. But a model can't read text: it only works with <b>numbers</b>.</>,
    <>① <b>Encode</b>: cut the text into <b>tokens</b>, and swap each token for its <b>ID</b>: its number in the model's word list (the vocabulary).</>,
    <>② Each ID picks its row in a big <b>table of numbers</b>. That row is the token's <b>vector</b>, like the word vectors in chapter 1.</>,
    <>③ <b>28 layers</b>: each token looks at the others and mixes in what matters. Here “?” looks most at “days” and “off”.</>,
    <>④ The <b>last</b> token's new vector is compared with <b>every token the model knows</b>. Each gets a score, and the scores become chances, in %.</>,
    <>⑤ <b>Pick</b> one: ID <b>{first[0]!.id}</b>. It's still just a number.</>,
    <>⑥ <b>Decode</b>: look ID {first[0]!.id} up in the <b>same vocabulary</b> → “{first[0]!.token}”. The first word of the answer.</>,
    <>↻ Add the new ID to the input and run <b>everything again</b>. One token per loop, until the answer is done.</>,
  ];
  const cell = (v: number, cx: number, top: number, j: number) => <rect key={j} x={cx - 11} y={top + j * 9} width={22} height={8} rx={1.5} fill="var(--foreground)" opacity={0.12 + v * 0.8} />;
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at === 7 && <button className="btn outline sm" onClick={() => setN(1)}><Play />Replay</button>}
      kinds={at <= 1 ? <><Kind k="computed" />a real tokenizer trained in your browser on Simform's text: {fmt(bpe.vocab.length)} tokens. <Kind k="fact" />Qwen3-0.6B's has 151,936.</>
        : <><Kind k="computed" />tokens and IDs. <Kind k="illustration" />the vector numbers and the odds. <Kind k="fact" />28 layers, 1,024 numbers per vector, 151,936 tokens: Qwen3-0.6B's config.</>}>
      <div className="pipe" style={{ marginBottom: 16 }}>
        {STAGES.map((s, i) => <div key={s} className={`box ${lit(i) ? 'now' : 'later'}`} style={{ flexBasis: 70, padding: '6px 8px' }}><b style={{ fontSize: 12 }}>{s}</b></div>)}
        <div className={`box ${at === 7 ? 'now' : 'later'}`} style={{ flex: '0 0 40px', padding: '6px 8px', textAlign: 'center' }}><b>↻</b></div>
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span className="tag">input</span><Bubble>{QUESTION}{at === 7 && <b> {decode(bpe, reply.slice(0, n).map(t => t.id))}</b>}</Bubble></div>
        {at >= 1 && at <= 6 && <svg viewBox={`0 0 ${W} ${at >= 3 ? 252 : at >= 2 ? 130 : 64}`} style={{ maxWidth: W }}>
          {[['tokens', 26], ['IDs', 56], ...(at >= 2 ? [['vectors', 98]] : []), ...(at >= 3 ? [['28 layers', 162], ['new vectors', 222]] : [])].map(([l, y]) =>
            <text key={l as string} x={4} y={y as number} fontSize={11} fill="var(--muted-foreground)">{l}</text>)}
          {q.map((t, i) => <g key={i}>
            <rect x={x(i) - 27} y={8} width={54} height={26} rx={5} fill="var(--background)" stroke="var(--border-strong)" />
            <text x={x(i)} y={26} textAnchor="middle" fontSize={13} className="mono" fill="var(--foreground)">{t.piece.replace(' ', '·')}</text>
            <text x={x(i)} y={56} textAnchor="middle" fontSize={13} fontWeight={600} className="mono" fill="var(--foreground)">{t.id}</text>
            {at >= 2 && vec[i]!.map((v, j) => cell(v, x(i), 70, j))}
            {at >= 3 && mixed[i]!.map((v, j) => cell(v, x(i), 196, j))}
          </g>)}
          {at >= 3 && <g>
            <rect x={LEFT} y={132} width={q.length * COL} height={50} rx={8} fill="none" stroke="var(--border-strong)" strokeDasharray="4 3" />
            {LOOKS.map((w, i) => <path key={i} d={`M${x(last)} 176 Q ${(x(i) + x(last)) / 2} ${176 - 18 - (last - i) * 8} ${x(i)} 176`} fill="none" stroke="var(--foreground)" strokeWidth={0.8 + w * 9} opacity={0.2 + w * 2} />)}
          </g>}
          {at >= 4 && <rect x={x(last) - 15} y={191} width={30} height={CELLS * 9 + 8} rx={4} fill="none" stroke="var(--foreground)" strokeWidth={2} />}
        </svg>}
        {at >= 4 && at <= 6 && <div className="rise" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 18, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 5 }}>
            <span className="tag">scores for every token · top 5 of {fmt(bpe.vocab.length)}</span>
            {first.map((o, i) => <div key={o.id} style={{ display: 'grid', gridTemplateColumns: '44px 64px 1fr 38px', gap: 8, alignItems: 'center', fontSize: 13 }}>
              <b className="mono">{o.id}</b><Piece t={o.token} on={at >= 5 && i === 0} /><Bar value={o.p} /><span className="mono muted">{Math.round(o.p * 100)}%</span></div>)}
          </div>
          {at === 6 && <div className="rise" style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
            <span className="tag">decode</span>
            <div style={{ fontSize: 18 }}><b className="mono">{first[0]!.id}</b> <span className="muted">→ vocabulary →</span> <Piece t={first[0]!.token} on /></div>
            <Bubble dark>{first[0]!.token}<span className="mono">▍</span></Bubble>
          </div>}
        </div>}
        {at === 7 && <div style={{ display: 'grid', gap: 10 }}>
          <span className="tag">IDs in → one new ID out, each loop</span>
          <div className="tokrow big">
            {q.map((t, i) => <span key={`q${i}`} className="t" style={{ opacity: 0.45 }}><Piece t={t.piece} /><small>{t.id}</small></span>)}
            {reply.slice(0, n).map((t, i) => <span key={`r${i}`} className={`t ${i === n - 1 ? 'rise' : ''}`}><Piece t={t.piece} on={i === n - 1} /><small><b>{t.id}</b></small></span>)}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span className="tag">decoded</span><Bubble dark>{decode(bpe, reply.slice(0, n).map(t => t.id))}<span className="mono">{n < reply.length ? '▍' : ''}</span></Bubble></div>
        </div>}
      </div>
    </Walk>
  );
}

// ================================================================ 3c · Attention: "leave" looks at its sentence and changes meaning
const LS = 150, LX = 60, LY = 200; // the drawing: pixels per unit, where [0, 0] is
const lp = (v: number[]) => { const l = Math.hypot(v[0]!, v[1]!) || 1; return [LX + (v[0]! / l) * LS, LY - (v[1]! / l) * LS] as const; }; // direction only
function LArrow({ v, label, w = 1.5, faint, dashed }: { v: number[]; label: string; w?: number; faint?: boolean; dashed?: boolean }) {
  const [x, y] = lp(v), a = Math.atan2(y - LY, x - LX), dx = Math.cos(a), dy = Math.sin(a);
  return <g opacity={faint ? 0.3 : 1} style={{ transition: 'opacity .3s' }}>
    <line x1={LX} y1={LY} x2={x - dx * 8} y2={y - dy * 8} stroke="var(--foreground)" strokeWidth={w} strokeDasharray={dashed ? '6 4' : undefined} style={{ transition: 'all .5s' }} />
    <polygon points={`${x},${y} ${x - dx * 10 - dy * 4.5},${y - dy * 10 + dx * 4.5} ${x - dx * 10 + dy * 4.5},${y - dy * 10 - dx * 4.5}`} fill="var(--foreground)" />
    <text x={x + dx * 10} y={y + dy * 10 + 4} fontSize={12.5} fontWeight={w > 2 ? 700 : 400} fill="var(--foreground)">{label}</text>
  </g>;
}

export function LeaveContext() {
  const [at, setAt] = useState(0);
  const [pick, setPick] = useState<'0' | '1'>('0');
  const s = at === 3 ? 1 : at === 4 ? Number(pick) : 0;
  const tokens = LEAVE_SENTENCES[s]!, mixed = leaveInContext(s), showMix = at >= 2;
  const say = [
    <>On its own, “leave” has <b>one</b> vector, halfway between <b>time off</b> and <b>going home</b>. It's equally close to both.</>,
    <>In “How much leave do I have?”, “leave” looks at <b>every word</b> and decides how much attention each one deserves. “much” and “have” get the most.</>,
    <>It <b>mixes in</b> their vectors, by those amounts. Its new vector points toward <b>time off</b>: now close to “vacation”.</>,
    <>Same word, other sentence. In “Can I leave early on Friday?” it pays attention to “early” and “Friday”, and points toward <b>going home</b>.</>,
    <>This is <b>attention</b>. A real model does it in each of its 28 layers, with 1,024 numbers per token instead of 2. Switch sentences.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at === 4 ? <Seg value={pick} options={[['0', 'How much leave do I have?'], ['1', 'Can I leave early on Friday?']]} onChange={setPick} /> : undefined}
      kinds={<><Kind k="illustration" />2-number vectors and attention amounts, picked by hand. <Kind k="computed" />the mix and the cosines. {at === 4 && <><Kind k="fact" />Qwen3-0.6B: 28 layers, 1,024 numbers per token.</>}</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 320px) 1fr', gap: 18, alignItems: 'center' }}>
        <svg viewBox="40 20 260 205" style={{ maxHeight: 300, userSelect: 'none' }}>
          <line x1={LX} y1={LY} x2={LX + LS + 30} y2={LY} stroke="var(--border-strong)" />
          <line x1={LX} y1={LY} x2={LX} y2={LY - LS - 20} stroke="var(--border-strong)" />
          <text x={LX + LS + 30} y={LY + 15} fontSize={11} textAnchor="end" fill="var(--muted-foreground)">time off →</text>
          <text x={LX + 4} y={LY - LS - 10} fontSize={11} fill="var(--muted-foreground)">↑ going somewhere</text>
          {LEAVE_REFS.map(([w, v]) => <LArrow key={w} v={v} label={w} faint />)}
          <LArrow v={LEAVE_ALONE} label={showMix ? '' : 'leave'} w={showMix ? 1.4 : 2.6} dashed={showMix} faint={showMix} />
          {showMix && <LArrow v={mixed} label="leave, here" w={2.6} />}
        </svg>
        <div style={{ display: 'grid', gap: 12, fontSize: 13 }}>
          {at >= 1 && <div className="rise" style={{ display: 'grid', gap: 5 }}>
            <span className="tag">how much “leave” looks at each word</span>
            {tokens.map(([t, , w], i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '58px 1fr 38px', gap: 8, alignItems: 'center' }}>
              <span className={`tok ${t === 'leave' ? 'on' : ''}`}>{t}</span><Bar value={w / 0.35} dim={w < 0.2} /><span className="mono muted">{Math.round(w * 100)}%</span></div>)}
          </div>}
          <div style={{ display: 'grid', gap: 5 }}>
            <span className="tag">how close “{showMix ? 'leave, here' : 'leave'}” is to… (cosine)</span>
            {LEAVE_REFS.map(([w, v]) => { const c = cosine(showMix ? mixed : LEAVE_ALONE, v); return <div key={w} style={{ display: 'grid', gridTemplateColumns: '58px 1fr 38px', gap: 8, alignItems: 'center' }}>
              <b>{w}</b><Bar value={c} /><span className="mono muted">{c.toFixed(2)}</span></div>; })}
          </div>
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ 4 · Not a search: the text is gone, only numbers are left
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
          <text x={310} y={20} textAnchor="middle" fontSize={13} fill="var(--foreground)">“How many days off?” →</text>
          <path d="M392 80 H 462" stroke="var(--foreground)" markerEnd="url(#nas-a)" />
          <rect x={472} y={56} width={160} height={48} rx={8} fill="var(--foreground)" />
          <text x={552} y={77} textAnchor="middle" fontSize={13} fill="var(--background)">a likely answer</text>
          <text x={552} y={94} textAnchor="middle" fontSize={11} fill="var(--background)" opacity={0.7}>no page to point at</text>
        </g>}
      </svg>
    </Walk>
  );
}

// ================================================================ 5 · A tiny model: it learns from text, and guesses past it
const TINY = trainNgram(TINY_WEB);
const PROMPT = 'At Simform, full-time staff get';

export function TinyModel() {
  const [at, setAt] = useState(0);
  const counts = nextWords(TINY, 'staff get').options;
  const out = generate(TINY, PROMPT).join(' ').replace(' .', '.');
  const say = [
    <>A tiny model learns from these <b>16 sentences</b> only. None mention Simform.</>,
    <>It learns which word usually comes <b>next</b>: after “staff get”, mostly “20”.</>,
    <>Ask about Simform: it says <b>20 days</b>, sounding sure. Simform gives <b>25</b>. That's a <b>hallucination</b>.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="computed" />trained in your browser. Northfield, Bluewater and Redstone are made up.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, alignItems: 'start' }}>
        <div style={{ fontSize: 12, lineHeight: 1.65, opacity: at === 0 ? 1 : at === 1 ? 0.7 : 0.3, transition: 'opacity .3s' }}>
          {TINY_WEB.map((s, i) => <div key={i}>{at === 1 && s.includes('staff get') ? <mark className="hl">{s}</mark> : s}</div>)}
        </div>
        <div style={{ display: 'grid', gap: 12 }}>
          {at >= 1 && <div className="card rise" style={{ display: 'grid', gap: 6 }}>
            <span className="tag">after “staff get”</span>
            {counts.map(o => <div key={o.word} style={{ display: 'grid', gridTemplateColumns: '50px 1fr 30px', gap: 8, alignItems: 'center', fontSize: 13 }}>
              <b className="mono">{o.word}</b><Bar value={o.p} /><span className="mono muted">{o.n}×</span></div>)}
          </div>}
          {at === 2 && <div className="rise" style={{ display: 'grid', gap: 8 }}>
            <Bubble dark>{PROMPT} <b>{out}</b></Bubble>
            <span style={{ fontSize: 13 }}>✗ Simform's handbook says <b>25 days</b>.</span>
          </div>}
        </div>
      </div>
    </Walk>
  );
}
