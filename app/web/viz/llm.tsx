// Chapter 2: how an LLM works, as four things you can play with. No formulas.
//   1. Be the LLM: pick the next word yourself, or let it pick.
//   2. Type anything and watch it turn into tokens, IDs and vectors.
//   3. Cross words out and watch “leave” lose its meaning (attention, without the maths).
//   4. Train a tiny model one sentence at a time: guess, check, adjust.
// No model needed: they run lib/tiny.ts in your browser, the same code the step files run.
import { Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SIMFORM } from '../../../data/corpus.ts';
import {
  encode, joinWords, LEAVE_ALONE, LEAVE_REFS, LEAVE_SENTENCES, leaveInContext, leaning, nextOptions, nextWords, sample, seeded, TINY_WEB, trainBpe, trainNgram, words,
} from '../../../lib/tiny.ts';
import { Bar, Kind, Seg, Walk } from './kit.tsx';

const fmt = (n: number) => n.toLocaleString('en');
const QUESTION = 'How many vacation days do I get?';
const Bubble = ({ children, dark }: { children: ReactNode; dark?: boolean }) =>
  <div className="doc" style={{ fontSize: 15, padding: '8px 12px', ...(dark ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;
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
    <>It picks what <b>sounds likely</b>, not what's <b>true</b>. “20 days” sounds just as fine as “25”. Chapter 3 comes back to this.</>,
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
          <div style={{ justifySelf: 'end' }}><Bubble>{QUESTION}</Bubble></div>
          <div style={{ justifySelf: 'start' }}>
            <Bubble dark>{written.map((w, i) => <span key={i} className={i === written.length - 1 ? 'rise' : ''} style={{ display: 'inline-block', whiteSpace: 'pre' }}>{w === '.' ? '.' : (i ? ' ' : '') + w}</span>)}
              {!done && <span className="mono" style={{ opacity: 0.7 }}>{written.length ? ' ▍' : '▍'}</span>}</Bubble>
          </div>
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

// ================================================================ 2 · Text → tokens → IDs → vectors
const SIMFORM_TEXT = SIMFORM.filter(d => d.md).map(d => d.md!.replace(/^#+ /gm, '')).join('\n');
let bpeCache: ReturnType<typeof trainBpe> | null = null;
/** A real tokenizer (byte-pair encoding, 400 merges), trained in your browser on Simform's own text. */
const simformBpe = () => (bpeCache ??= trainBpe(SIMFORM_TEXT, 400));
const PRESETS: [string, string][] = [['Leo', QUESTION], ['rare words', 'Reimbursement for ergonomic equipment'], ['made up', 'Zorblax quibbles']];

/** A token's vector as a small column of shaded cells (illustration: the shades come from its ID). */
function Cells({ id }: { id: number }) {
  const r = seeded(id + 7);
  return <span style={{ display: 'grid', gap: 1.5 }}>{Array.from({ length: 6 }, (_, i) => <i key={i} style={{ width: 22, height: 6, borderRadius: 1.5, background: 'var(--foreground)', opacity: 0.12 + r() * 0.8 }} />)}</span>;
}

export function Tokens() {
  const [at, setAt] = useState(0);
  const [text, setText] = useState(QUESTION);
  const bpe = simformBpe();
  const toks = useMemo(() => encode(bpe, text), [bpe, text]);
  const say = [
    <>A model doesn't read letters. It reads <b>tokens</b>: common words stay whole, rare words get cut into <b>pieces</b>. Type anything.</>,
    <>Each token has a number: its <b>ID</b>, its place in the model's word list. From now on, the model only sees these numbers.</>,
    <>Each ID then picks up its <b>vector</b>: a list of numbers, like chapter 1's arrows. Everything after this is done on vectors.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={<>
        <input className="field" value={text} onChange={e => setText(e.target.value)} placeholder="Type anything" style={{ flex: '1 1 240px', minWidth: 0 }} />
        <Seg value={PRESETS.find(([, t]) => t === text)?.[0] ?? ''} options={PRESETS.map(([k]) => [k, k] as [string, string])} onChange={k => setText(PRESETS.find(([n]) => n === k)![1])} />
      </>}
      kinds={<><Kind k="computed" />a real tokenizer, trained in your browser on Simform's files: {fmt(bpe.vocab.length)} tokens. <Kind k="fact" />Qwen3-0.6B's word list has 151,936. {at === 2 && <><Kind k="illustration" />the shades: placeholders for each token's numbers.</>}</>}>
      <div style={{ display: 'grid', gap: 14 }}>
        <div className="tokrow big" style={{ minHeight: 40 }}>
          {toks.map((t, i) => <span key={i} className="t">
            <span className="tok">{t.piece.startsWith(' ') ? <><span className="faint">·</span>{t.piece.slice(1)}</> : t.piece}</span>
            {at >= 1 && <small className="rise"><b>{t.id < 0 ? '?' : t.id}</b></small>}
            {at >= 2 && t.id >= 0 && <span className="rise"><Cells id={t.id} /></span>}
          </span>)}
        </div>
        <span className="muted" style={{ fontSize: 13 }}>
          <b className="mono">{text.length}</b> characters → <b className="mono">{toks.length}</b> tokens
          {toks.length > 0 && <> · about <b className="mono">{(text.length / toks.length).toFixed(1)}</b> characters per token</>}
          {at === 0 && <>. A dot (·) marks a space in front of a word.</>}
        </span>
      </div>
    </Walk>
  );
}

// ================================================================ 3 · Each word looks at the others: “leave” finds its meaning
const AS = 120, AX = 40, AY = 150; // the arrow plot: pixels per unit, where [0, 0] is
const ap = (v: number[]) => { const l = Math.hypot(v[0]!, v[1]!) || 1; return [AX + (v[0]! / l) * AS, AY - (v[1]! / l) * AS] as const; }; // direction only
function MArrow({ v, label, w = 1.5, faint, dashed }: { v: number[]; label?: string; w?: number; faint?: boolean; dashed?: boolean }) {
  const [x, y] = ap(v), a = Math.atan2(y - AY, x - AX), dx = Math.cos(a), dy = Math.sin(a);
  return <g opacity={faint ? 0.3 : 1}>
    <line x1={AX} y1={AY} x2={x - dx * 8} y2={y - dy * 8} stroke="var(--foreground)" strokeWidth={w} strokeDasharray={dashed ? '5 4' : undefined} />
    <polygon points={`${x},${y} ${x - dx * 10 - dy * 4.5},${y - dy * 10 + dx * 4.5} ${x - dx * 10 + dy * 4.5},${y - dy * 10 - dx * 4.5}`} fill="var(--foreground)" />
    {label && <text x={x + dx * 8 + 2} y={y + dy * 8 + 4} fontSize={12} fontWeight={w > 2 ? 700 : 400} fill="var(--foreground)">{label}</text>}
  </g>;
}
const CHAR = 8.2, PAD = 18, GAP = 8; // word chips in the sentence row: width per character, inner padding, gap

export function LookAround() {
  const [at, setAt] = useState(0);
  const [s, setS] = useState<'0' | '1'>('0');
  const [ignore, setIgnore] = useState<Set<number>>(new Set());
  useEffect(() => { setIgnore(new Set()); if (at <= 2) setS('0'); if (at === 3) setS('1'); }, [at]);
  const sentence = LEAVE_SENTENCES[Number(s)]!, me = sentence.findIndex(([t]) => t === 'leave');
  const looking = at >= 1, turned = at >= 2;
  const v = turned ? leaveInContext(Number(s), ignore) : LEAVE_ALONE;
  const lean = leaning(v);
  const toggle = (i: number) => { if (at !== 4 || i === me) return; const n = new Set(ignore); n.has(i) ? n.delete(i) : n.add(i); setIgnore(n); };
  // where each chip sits
  const xs: number[] = []; let x = 4;
  for (const [t] of sentence) { xs.push(x); x += t.length * CHAR + PAD + GAP; }
  const W = x, mid = (i: number) => xs[i]! + (sentence[i]![0].length * CHAR + PAD) / 2;
  const total = sentence.filter((_, i) => !ignore.has(i)).reduce((t, [, , w]) => t + w, 0);
  const say = [
    <>On its own, “leave” could mean <b>time off</b> or <b>going home</b>. Its arrow points halfway between.</>,
    <>In a sentence, it <b>looks at the other words</b>. A thicker line means it looks more. Here, at “much” and “have”.</>,
    <>It borrows some of their meaning, and its arrow <b>turns toward time off</b>.</>,
    <>Another sentence: it looks at “early” and “Friday”, and turns toward <b>going home</b>.</>,
    <>Your turn: <b>click a word</b> to cross it out, and watch “leave” lose its meaning. This looking around is called <b>attention</b>.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at === 4 ? <Seg value={s} options={[['0', 'How much leave do I have?'], ['1', 'Can I leave early on Friday?']]} onChange={k => { setS(k); setIgnore(new Set()); }} /> : undefined}
      kinds={<><Kind k="illustration" />2-number vectors and how much “leave” looks at each word, picked by hand. <Kind k="computed" />the turned arrow. A real model does this in every layer (Qwen3-0.6B has 28), for every word at once.</>}>
      <div style={{ display: 'grid', gap: 16 }}>
        <svg viewBox={`0 0 ${W} 96`} style={{ maxWidth: W, userSelect: 'none' }}>
          {looking && sentence.map(([, , w], i) => i !== me && !ignore.has(i) && <path key={i} className="rise"
            d={`M${mid(me)} 58 Q ${(mid(me) + mid(i)) / 2} ${58 - 22 - Math.abs(i - me) * 9} ${mid(i)} 58`} fill="none" stroke="var(--foreground)"
            strokeWidth={1 + (w / total) * 16} opacity={0.25 + (w / total) * 2} strokeLinecap="round" />)}
          {sentence.map(([t], i) => { const off = ignore.has(i), on = i === me, cw = t.length * CHAR + PAD;
            return <g key={i} onClick={() => toggle(i)} style={{ cursor: at === 4 && !on ? 'pointer' : 'default' }} opacity={(!looking && !on) || off ? 0.3 : 1}>
              <rect x={xs[i]} y={60} width={cw} height={28} rx={6} fill={on ? 'var(--foreground)' : 'var(--background)'} stroke="var(--border-strong)" />
              <text x={xs[i]! + cw / 2} y={79} textAnchor="middle" fontSize={14} fill={on ? 'var(--background)' : 'var(--foreground)'} textDecoration={off ? 'line-through' : undefined}>{t}</text>
            </g>; })}
        </svg>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 260px) 1fr', gap: 22, alignItems: 'center' }}>
          <svg viewBox="20 15 220 150" style={{ maxHeight: 220 }}>
            <line x1={AX} y1={AY} x2={AX + AS + 20} y2={AY} stroke="var(--border-strong)" />
            <line x1={AX} y1={AY} x2={AX} y2={AY - AS - 10} stroke="var(--border-strong)" />
            {LEAVE_REFS.map(([w, r]) => <MArrow key={w} v={r} label={w} faint />)}
            {turned && <MArrow v={LEAVE_ALONE} faint dashed />}
            <MArrow v={v} label="leave" w={2.6} />
          </svg>
          <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
            <span className="tag" style={{ justifySelf: 'start' }}>what “leave” means here</span>
            <div style={{ position: 'relative', height: 26 }}>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 12, height: 2, background: 'var(--border-strong)' }} />
              <div style={{ position: 'absolute', top: 4, left: `calc(${lean * 100}% - 9px)`, width: 18, height: 18, borderRadius: 9, background: 'var(--foreground)', transition: 'left .4s' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>time off</b><b>going home</b></div>
            {at === 4 && ignore.size > 0 && <span className="muted rise" style={{ fontSize: 12 }}>Fewer clues, less meaning: “leave” drifts back to the middle.</span>}
          </div>
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ 4 · Training: guess the next word, check, adjust. Again and again
// The 5 sentences of TINY_WEB about annual leave. Chapter 3 trains the same tiny model on all 16, then asks it about Simform.
const LESSONS = TINY_WEB.filter(t => /staff get/.test(t));
const CONTEXT = 'staff get';
/** The word that really follows “staff get” in a sentence. */
const answerIn = (t: string) => { const w = words(t), i = w.findIndex((x, k) => x === 'staff' && w[k + 1] === 'get'); return w[i + 2]!; };

export function Training() {
  const [at, setAt] = useState(0);
  const [n, setN] = useState(0); // sentences read so far
  useEffect(() => { if (at === 0) setN(0); if (at === 2) setN(k => Math.max(k, 3)); if (at === 3) setN(LESSONS.length); }, [at]);
  /** What the model would say after reading the first k sentences. */
  const guessAfter = (k: number) => (k ? nextWords(trainNgram(LESSONS.slice(0, k)), CONTEXT).options : []);
  const now = guessAfter(n);
  const say = [
    <>Before training, the model knows <b>nothing</b>. After “staff get”, it has no idea what comes next.</>,
    <>Training is a guessing game: it reads a sentence, <b>guesses</b> each next word, then <b>checks</b> the real one. Press <b>Read the next sentence</b>.</>,
    <>Every check <b>adjusts</b> its numbers a little, so the right word gets a bigger chance next time. After “staff get”, “20” is winning.</>,
    <>A real model plays this game on <b>trillions</b> of words. The adjusted numbers are its <b>weights</b>. The text itself isn't kept.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={<>
        <button className="btn default sm" onClick={() => setN(k => Math.min(LESSONS.length, k + 1))} disabled={n >= LESSONS.length}><Play />Read the next sentence</button>
        <button className="btn outline sm" onClick={() => setN(0)} disabled={!n}><RotateCcw />Start over</button>
      </>}
      kinds={<><Kind k="computed" />a tiny model that counts what came after the last 2 words. A real LLM adjusts numbers instead of counting. <Kind k="illustration" />the sentences: the companies are made up.{at === 3 && <> <Kind k="fact" />Qwen3 was trained on about 36 trillion tokens (Qwen3 technical report, 2025).</>}</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 22, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
          <span className="tag" style={{ justifySelf: 'start' }}>training text</span>
          {LESSONS.map((t, i) => {
            const read = i < n, next = i === n, guess = guessAfter(i)[0]?.word, real = answerIn(t);
            const [before, after] = t.split(new RegExp(`(?<=staff get )${real}`));
            return <div key={i} className={read && i === n - 1 ? 'rise' : ''} style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 8, alignItems: 'center', opacity: read || next ? 1 : 0.3, transition: 'opacity .3s' }}>
              <span>{before}{read ? <mark className="hl">{real}</mark> : <b className="mono">___</b>}{after}</span>
              <span className="mono" style={{ fontSize: 12 }}>{read ? <>guessed {guess ?? '?'} {guess === real ? '✓' : '✗'}</> : next ? <span className="muted">reading next</span> : ''}</span>
            </div>;
          })}
        </div>
        <div className="card" style={{ display: 'grid', gap: 8 }}>
          <span className="tag" style={{ justifySelf: 'start' }}>after “{CONTEXT}”, the next word is…</span>
          {now.length ? now.map(o => <div key={o.word} style={{ display: 'grid', gridTemplateColumns: '54px 1fr 40px', gap: 8, alignItems: 'center', fontSize: 13 }}>
            <b className="mono">{o.word}</b><Bar value={o.p} /><span className="mono muted">{Math.round(o.p * 100)}%</span></div>)
            : <span className="muted" style={{ fontSize: 13 }}>No idea yet: it hasn't read anything.</span>}
          <span className="muted" style={{ fontSize: 12 }}>Read {n} of {LESSONS.length} sentences.</span>
        </div>
      </div>
    </Walk>
  );
}
