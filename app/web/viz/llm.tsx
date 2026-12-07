// Chapter 1: what an LLM is and what it can't do, for someone who has never thought about it. Everything here is live:
// a small local model for the next word, your ChatGPT account for the rest.
import { Play, RotateCcw, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Calls, postLive, sofar, type Call } from '../calls.tsx';
import { Bar, ErrorNote, Figure, RunBar, Seg, useRun } from './kit.tsx';

type Ask = { text: string; account: string; model: string; ms: number; usage: { input: number; output: number; reasoning: number }; calls: Call[] };
type Msg = { role: 'user' | 'assistant'; content: string };

/** One real ChatGPT call. `onCalls` sees it live: thinking, then the answer as it's written. */
const ask = (body: { system?: string; messages: Msg[]; title?: string }, onCalls: (c: Call[]) => void = () => {}) => postLive<Ask>('/api/viz/ask', body, onCalls);

/** What a call has so far, for showing while it runs: its text, or its thinking, or a placeholder. */

/** A token as it really is: a leading space shown as a faint dot, so " 25" and "25" look different. */
const Piece = ({ t }: { t: string }) => <span className="tok">{t.startsWith(' ') ? <><span className="faint">·</span>{t.slice(1)}</> : t.replace(/\n/g, '↵')}</span>;

// ---------- 1 · An LLM writes the likeliest next piece, again and again (live, Qwen3-0.6B) ----------
const STARTS: [string, string][] = [['The capital of France is', 'Something the internet knows'], ['At Acme, full-time staff get', 'Something about Acme']];

export function NextWord() {
  const [start, setStart] = useState(STARTS[0]![0]);
  const [added, setAdded] = useState<string[]>([]);
  const [options, setOptions] = useState<{ token: string; p: number }[] | null>(null);
  const [phase, setPhase] = useState<'idle' | 'reading' | 'scored' | 'added'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(0); // words still to write in "Write a sentence"
  const [calls, setCalls] = useState<Call[]>([]);
  const text = start + added.join('');
  const busy = phase === 'reading' || phase === 'scored';

  const step = async (current: string) => {
    setPhase('reading'); setError(null);
    try {
      const d = await fetch('/api/viz/next', { method: 'POST', body: JSON.stringify({ text: current }) }).then(r => r.json());
      setCalls(c => [...c, ...(d.calls ?? [])]);
      if (d.error) throw new Error(d.error);
      setOptions(d.options); setPhase('scored');
      await new Promise(r => setTimeout(r, 900));
      setAdded(a => [...a, d.options[0].token]); setPhase('added');
    } catch (e) { setError(String((e as Error).message)); setPhase('idle'); setLeft(0); }
  };
  useEffect(() => { if (left > 0 && phase === 'added') { setLeft(left - 1); if (left > 1) step(text); } }, [phase]);
  const reset = (s = start) => { setStart(s); setAdded([]); setOptions(null); setPhase('idle'); setLeft(0); setCalls([]); };
  const stage = phase === 'reading' ? 0 : phase === 'scored' ? 1 : phase === 'added' ? 3 : -1;

  return (
    <Figure
      controls={<>
        <Seg value={start} onChange={v => reset(v)} options={STARTS} />
        <button className="btn default sm" disabled={busy || left > 0} onClick={() => step(text)}><Play />Next word</button>
        <button className="btn outline sm" disabled={busy || left > 0} onClick={() => { setLeft(8); step(text); }}>Write 8 more</button>
        <button className="btn ghost sm" onClick={() => reset()}><RotateCcw />Start over</button>
      </>}
      caption={added.length >= 3
        ? <>It never looked anything up. Each piece is just <b>the likeliest next piece</b> after everything before it, based on the text it was trained on. For France, likely is true. Acme's handbook was never in that text (it says <b>25 days</b>), so for Acme, likely is a guess.</>
        : <>A large language model (LLM) does one thing: it reads the text so far, scores <b>every possible next piece</b>, adds a likely one, and repeats. This is a real small model on your Mac. Press <b>Next word</b>.</>}
      behind={<Calls calls={calls} />}>
      {error ? <ErrorNote error={error} what="small LLM (Qwen3-0.6B)" /> : <>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {['Read the text', 'Score every next piece', 'Pick the likeliest', 'Add it, repeat'].map((s, i) => (
            <span key={s} className={`stage-chip ${i === stage || (stage === 1 && i === 2) ? 'now' : i < stage ? 'past' : ''}`}>{i + 1}. {s}</span>
          ))}
        </div>
        <div className="doc" style={{ fontSize: 15, minHeight: 44 }}>
          {start}{added.map((t, i) => <span key={i} className={i === added.length - 1 && phase === 'added' ? 'rise' : ''} style={{ fontWeight: 600 }}>{t}</span>)}
          <span className="muted"> ▍</span>
        </div>
        <div style={{ marginTop: 12, display: 'grid', gap: 4, maxWidth: 460, minHeight: 130 }}>
          <div className="lbl">{phase === 'reading' ? 'The model is reading…' : options ? 'Its top 5 guesses for the next piece, out of about 150,000' : 'Its guesses appear here'}</div>
          {options && phase !== 'reading' && options.map((o, i) => (
            <div key={i} className="rise" style={{ display: 'grid', gridTemplateColumns: '110px 1fr 48px', gap: 10, alignItems: 'center', opacity: i ? 0.6 : 1 }}>
              <span><Piece t={o.token} /></span><Bar value={o.p} dim={i > 0} /><span className="mono">{(o.p * 100).toFixed(o.p < 0.1 ? 1 : 0)}%</span>
            </div>
          ))}
        </div>
      </>}
    </Figure>
  );
}

// ---------- 2 · No memory: the app re-sends the whole chat every turn (live, ChatGPT) ----------
const SYSTEM = 'You are a helpful assistant. Answer in one or two short sentences.';
const SUGGEST = ["Hi, I'm Priya. I work in Acme's Support team.", 'I want to plan a holiday in August.', "What's my name, and which team am I in?"];

type Thread = { msgs: Msg[]; turns: { sent: number; input: number }[]; live: Call[] };
const EMPTY: Thread = { msgs: [], turns: [], live: [] };
const APPS = [['whole', 'App sends the whole chat'], ['new', 'App sends only the new message']] as const;

// Both apps get the same messages at once, so the difference shows on every turn: bright = sent this turn, faded = left out.
export function ChatStack() {
  const [th, setTh] = useState<Record<'whole' | 'new', Thread>>({ whole: EMPTY, new: EMPTY });
  const [calls, setCalls] = useState<Call[]>([]);
  const [draft, setDraft] = useState(SUGGEST[0]!);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turn = th.whole.turns.length + 1;
  const patch = (k: 'whole' | 'new', f: (t: Thread) => Partial<Thread>) => setTh(all => ({ ...all, [k]: { ...all[k], ...f(all[k]) } }));
  const send = async () => {
    const mine: Msg = { role: 'user', content: draft.trim() };
    if (!mine.content) return;
    setBusy(true); setError(null);
    for (const k of ['whole', 'new'] as const) patch(k, t => ({ msgs: [...t.msgs, mine] }));
    try {
      const done = await Promise.all(APPS.map(([k, name]) => {
        const sent = k === 'whole' ? [...th.whole.msgs, mine] : [mine];
        return ask({ system: SYSTEM, messages: sent, title: `Turn ${turn}: ${name.replace('App sends ', '')}` }, live => patch(k, () => ({ live })))
          .then(d => { patch(k, t => ({ msgs: [...t.msgs, { role: 'assistant', content: d.text }], turns: [...t.turns, { sent: sent.length, input: d.usage.input }], live: [] })); return d.calls; });
      }));
      setCalls(c => [...c, ...done.flat()]);
      const next = SUGGEST.find(s => ![...th.whole.msgs, mine].some(m => m.content === s));
      setDraft(next ?? '');
    } catch (e) {
      setError((e as Error).message);
      setTh(all => ({ whole: { ...all.whole, msgs: th.whole.msgs, live: [] }, new: { ...all.new, msgs: th.new.msgs, live: [] } }));
    }
    setBusy(false);
  };
  const max = Math.max(1, ...th.whole.turns.map(t => t.input));
  const lastW = th.whole.turns.at(-1), lastN = th.new.turns.at(-1);
  return (
    <Figure
      controls={<>
        <input className="field" style={{ flex: 1, minWidth: 220 }} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && !busy && send()} placeholder="Type a message" />
        <button className="btn default sm" onClick={send} disabled={busy || !draft.trim()}><Send />{busy ? 'Waiting…' : 'Send'}</button>
        <button className="btn ghost sm" onClick={() => { setTh({ whole: EMPTY, new: EMPTY }); setCalls([]); setDraft(SUGGEST[0]!); }}><RotateCcw />Start over</button>
      </>}
      caption={th.whole.turns.length >= 3
        ? <>Same messages, two apps. Left sent the <b>whole chat</b> ({lastW!.input} tokens) and the answer knows your name. Right sent <b>only the new message</b> ({lastN!.input} tokens), so the model never saw it. The model remembers nothing: <b>only what is in the prompt counts</b>.</>
        : <>Each message goes to two apps at once. <b>Bright</b> bubbles are what that app sent to ChatGPT this turn; <b>faded</b> ones were left out. Send the three messages.</>}
      behind={<Calls calls={[...calls, ...th.whole.live, ...th.new.live]} />}>
      {error && <ErrorNote error={error} what="ChatGPT account" />}
      <div className="grid2">
        {APPS.map(([k, name]) => {
          const t = th[k], last = t.turns.at(-1);
          // How many messages at the end of the chat went into the latest prompt (the reply itself is the output, not sent).
          const waiting = t.msgs.at(-1)?.role === 'user', replied = !waiting && t.turns.length > 0;
          const sentFrom = waiting ? (k === 'whole' ? 0 : t.msgs.length - 1) : replied ? t.msgs.length - 1 - last!.sent : t.msgs.length;
          return (
            <div key={k} className="card on" style={{ display: 'flex', flexDirection: 'column' }}>
              <h6>{name}</h6>
              <div style={{ display: 'grid', gap: 6, flex: 1, alignContent: 'start' }}>
                {!t.msgs.length && <span className="muted" style={{ fontSize: 12 }}>Nothing sent yet.</span>}
                {t.msgs.map((m, i) => {
                  const isReply = replied && i === t.msgs.length - 1;
                  const inPrompt = !isReply && i >= sentFrom;
                  return (
                    <div key={i} className={`doc ${inPrompt || isReply ? 'rise' : 'faint'}`} style={{ justifySelf: m.role === 'user' ? 'end' : 'start', maxWidth: '85%', padding: '5px 9px', ...(m.role === 'assistant' ? { background: 'var(--foreground)', color: 'var(--background)' } : {}), ...(inPrompt ? { boxShadow: '0 0 0 1.5px var(--foreground)' } : {}) }}>{m.content}</div>
                  );
                })}
                {waiting && <div className="doc muted" style={{ justifySelf: 'start', padding: '5px 9px', maxWidth: '85%' }}>{sofar(t.live)}</div>}
              </div>
              {t.turns.length > 0 && (
                <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--border)', display: 'grid', gap: 3 }}>
                  <span className="muted" style={{ fontSize: 11.5 }}>Tokens ChatGPT read</span>
                  {t.turns.map((x, i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '52px 1fr 64px', gap: 8, alignItems: 'center', fontSize: 11.5 }}>
                      <span className="muted">turn {i + 1}</span><Bar value={x.input / max} dim={i !== t.turns.length - 1} /><span className="mono">{x.input} tok</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Figure>
  );
}

// ---------- 3 · Only so much fits: Acme's real files against the model's real context window ----------
type Corpus = { files: { path: string; title: string; tokens: number }[]; archive: number };
type Details = { default: string; accounts: { account: string; models: { id: string; contextWindow: number | null }[] }[] };

export function ContextWindow() {
  const [corpus, setCorpus] = useState<Corpus | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [n, setN] = useState(0);
  const [extra, setExtra] = useState<0 | 1 | 2>(0); // 1 = + the archive, 2 = a whole company drive (estimated)
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/viz/corpus').then(r => r.json()).then(setCorpus, e => setError(String(e)));
    fetch('/api/models/details').then(r => r.json()).then(d => d.error ? setError(d.error) : setDetails(d), e => setError(String(e)));
  }, []);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const fill = () => { clearInterval(timer.current); timer.current = setInterval(() => setN(x => { if (!corpus || x >= corpus.files.length) { clearInterval(timer.current); return x; } return x + 1; }), 120); };
  useEffect(() => () => clearInterval(timer.current), []);
  const all = details?.accounts.flatMap(a => a.models) ?? [];
  const model = all.find(m => m.id === details?.default && m.contextWindow) ?? all.find(m => m.contextWindow) ?? null;
  if (error) return <Figure><ErrorNote error={error} what="ChatGPT account" /></Figure>;
  if (!corpus || !model) return <Figure><div className="muted">Loading Acme's files and your model's limit…</div></Figure>;
  const window = model.contextWindow!;
  const files = corpus.files;
  const avg = files.reduce((s, f) => s + f.tokens, 0) / files.length;
  const DRIVE = 60000;
  const used = files.slice(0, n).reduce((s, f) => s + f.tokens, 0) + (extra === 1 ? corpus.archive * avg : extra === 2 ? (DRIVE - files.length) * avg : 0);
  const over = used > window;
  const fmt = (x: number) => Math.round(x).toLocaleString('en');
  return (
    <Figure
      controls={<>
        <button className="btn default sm" onClick={() => setN(Math.min(files.length, n + 1))} disabled={n >= files.length}>Add one file</button>
        <button className="btn outline sm" onClick={fill} disabled={n >= files.length}>Add all {files.length}</button>
        <button className="btn outline sm" onClick={() => { setN(files.length); setExtra(1); }} disabled={extra >= 1}>+ the archive ({fmt(corpus.archive)} files)</button>
        <button className="btn outline sm" onClick={() => { setN(files.length); setExtra(2); }} disabled={extra === 2}>A whole company drive ({fmt(DRIVE)} files)</button>
        <button className="btn ghost sm" onClick={() => { clearInterval(timer.current); setN(0); setExtra(0); }}><RotateCcw />Empty</button>
      </>}
      caption={over
        ? <>It doesn't fit: <b>{(used / window).toFixed(1)}×</b> more than {model.id} can read at once.{extra === 2 ? ' (Estimated: 60,000 files the size of Acme\'s average.)' : ''} Real companies are this size.</>
        : used > 0 ? <>It fits, for now. But <b>every question</b> would make the model read all ≈{fmt(used)} tokens again: slower, it uses up your account's limit, and the one sentence that answers the question is lost in the pile. And companies grow.</>
        : <>A model reads a limited amount of text per question: its <b>context window</b>. Yours ({model.id}) takes <b>{fmt(window)}</b> tokens, about {fmt(window / 500)} pages. Why not paste in all of Acme's files? Add them and see.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 70px', gap: 10, alignItems: 'center' }}>
        <div style={{ position: 'relative', height: 26, border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden', background: 'var(--background)' }}>
          <div style={{ position: 'absolute', inset: 0, width: `${Math.min(1, used / window) * 100}%`, background: 'var(--foreground)', transition: 'width .3s' }} />
        </div>
        <b className="mono" style={{ textAlign: 'right' }}>{Math.round((used / window) * 100)}%</b>
      </div>
      <div className="lbl" style={{ margin: '6px 0 12px' }}>≈{fmt(used)} of {fmt(window)} tokens{over ? ' · overflow' : ''} <span className="muted" style={{ fontWeight: 400 }}>· the window size is the model's own; file sizes are estimates (about 4 characters per token)</span></div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {files.map((f, i) => (
          <i key={f.path} title={`${f.title} · ≈${fmt(f.tokens)} tokens`} style={{ width: 16, height: 20, borderRadius: 3, border: '1px solid var(--border-strong)', background: i < n ? 'var(--foreground)' : 'var(--background)', transition: 'background .2s' }} />
        ))}
      </div>
      <div style={{ marginTop: 8, fontSize: 12.5 }}>
        {n === 0 ? <span className="muted">Each square is one of Acme's {files.length} files.</span>
          : extra === 0 ? <>Added <b className="mono">{files[n - 1]!.path.split('/').pop()}</b> <span className="muted">· ≈{fmt(files[n - 1]!.tokens)} tokens · {n} of {files.length} files</span></>
          : <>All {files.length} files, plus <b>{fmt(extra === 1 ? corpus.archive : DRIVE - files.length)}</b> more <span className="muted">· about {fmt((extra === 1 ? corpus.archive : DRIVE - files.length) * avg)} tokens</span></>}
      </div>
    </Figure>
  );
}

// ---------- 4 · It only knows what it read: three real questions, then Acme's real page ----------
const QUESTIONS = [
  { kind: 'Private', q: 'How many vacation days do Acme employees get per year?', page: 'Acme Employee Handbook › Annual leave', says: 'Full-time staff get 25 days of annual leave a year, plus public holidays.', why: 'Acme’s handbook was never on the internet, so it was never read.' },
  { kind: 'New', q: 'How many weeks of paid parental leave does Acme give since March 2026?', page: 'Parental Leave Policy (2026 update)', says: 'From 1 March 2026, the primary caregiver receives 20 weeks of fully paid parental leave.', why: 'Training stopped at a date. A rule changed after that is unknown to it.' },
  { kind: 'Too specific', q: 'What does error E-4471 mean on my Acme laptop?', page: 'IT Knowledge Base › E-4471', says: 'E-4471: VPN certificate expired. Open Self Service, run “Renew VPN profile”, then restart AcmeVPN.', why: 'An internal error code. Anything it says is a guess that sounds real.' },
];

export function Knows() {
  const [answers, setAnswers] = useState<(Ask | null)[]>([null, null, null]);
  const [live, setLive] = useState<Call[][]>([[], [], []]);
  const [error, setError] = useState<string | null>(null);
  const got = answers.every(Boolean);
  const run = useRun(3, [400, 400, 600], got || !!error, 1);
  const go = () => {
    setAnswers([null, null, null]); setLive([[], [], []]); setError(null); run.run();
    QUESTIONS.forEach((x, i) => ask({ system: 'Answer in at most two short sentences.', messages: [{ role: 'user', content: x.q }], title: `Asked ChatGPT: ${x.kind.toLowerCase()}` },
      c => setLive(l => l.map((v, j) => (j === i ? c : v))))
      .then(d => setAnswers(a => a.map((v, j) => (j === i ? d : v))), e => setError((e as Error).message)));
  };
  return (
    <Figure
      controls={<RunBar stages={['Ask ChatGPT, no files', 'Answers come back', "Show Acme's real page"]} run={{ ...run, run: go }} label="Ask all three" />}
      caption={run.done ? <>Acme's files were never in its training. So it says it doesn't know, or worse, <b>makes up something that sounds right</b>.</>
        : <>Three real questions an Acme employee asks, sent to ChatGPT with nothing else. What will it say? Press <b>Ask all three</b>.</>}
      behind={<Calls calls={live.flat()} />}>
      {error && <ErrorNote error={error} what="ChatGPT account" />}
      <div className="mono muted" style={{ fontSize: 11.5, marginBottom: 8 }}>Sent each time: system “Answer in at most two short sentences.” + the question. No files.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        {QUESTIONS.map((x, i) => (
          <div key={x.q} className="card" style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
            <span className="lbl">{x.kind}</span>
            <div className="doc" style={{ padding: '5px 9px', fontWeight: 600 }}>{x.q}</div>
            <div className={`doc ${answers[i] ? '' : 'muted'}`} style={{ padding: '5px 9px', fontSize: 12, ...(answers[i] ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>
              {answers[i]?.text ?? sofar(live[i]!, run.running ? 'waiting…' : '…')}
            </div>
            {run.done && <div className="rise" style={{ borderTop: '1px dashed var(--border-strong)', paddingTop: 6, fontSize: 12 }}>
              <div className="lbl">Acme's page: {x.page}</div>
              <div style={{ marginTop: 3 }}>{x.says}</div>
              <div className="muted" style={{ marginTop: 4, fontSize: 11.5 }}>{x.why}</div>
            </div>}
          </div>
        ))}
      </div>
    </Figure>
  );
}

// ---------- 5 · The fix: paste the right page into the prompt (live) ----------
const FIX_SYSTEM = 'Answer in at most two short sentences, only from the sources below. After each fact, write its source number, like [1]. If the sources don\'t say, answer "I don\'t know."';

export function HandThePage() {
  const [which, setWhich] = useState('0');
  const x = QUESTIONS[Number(which)]!;
  const user = `Sources:\n[1] ${x.page}\n${x.says}\n\nQuestion: ${x.q}`;
  const [out, setOut] = useState<Ask | null>(null);
  const [live, setLive] = useState<Call[]>([]);
  const [error, setError] = useState<string | null>(null);
  const run = useRun(3, [700, 600, 400], !!out || !!error, 1);
  const go = () => { setOut(null); setLive([]); setError(null); run.run(); ask({ system: FIX_SYSTEM, messages: [{ role: 'user', content: user }], title: 'Asked ChatGPT, with the page' }, setLive).then(setOut, e => setError((e as Error).message)); };
  return (
    <Figure
      controls={<>
        <Seg value={which} onChange={v => { setWhich(v); setOut(null); setLive([]); run.reset(); }} options={QUESTIONS.map((q, i) => [String(i), q.kind] as [string, string])} />
        <RunBar stages={['Find the page', 'Paste it into the prompt', 'The model answers']} run={{ ...run, run: go }} label="Ask with the page" />
      </>}
      caption={run.done && out ? <>Same model, same question. With the page <b>in the prompt</b>, it answered from it and pointed to it: <b>[1]</b>. Only {out.usage.input} tokens.</>
        : <>Same question, but first we find Acme's page and paste it in front of the question. Press <b>Ask with the page</b>.</>}
      behind={<Calls calls={live} />}>
      {error && <ErrorNote error={error} what="ChatGPT account" />}
      <div className="grid2" style={{ alignItems: 'start' }}>
        <div className={`card ${run.at === 1 ? 'on' : ''}`}>
          <h6>The prompt sent to ChatGPT</h6>
          <div className="mono" style={{ fontSize: 11.5, whiteSpace: 'pre-wrap', display: 'grid', gap: 6 }}>
            <div><span className="muted">system · </span>{FIX_SYSTEM}</div>
            <div><span className="muted">user · </span>{run.at >= 1 || run.done ? <><b className="rise">{`Sources:\n[1] ${x.page}\n${x.says}\n\n`}</b>{`Question: ${x.q}`}</> : `Question: ${x.q}`}</div>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
          <div className="lbl">Answer</div>
          <div className={`doc ${out ? '' : 'muted'}`} style={out ? { background: 'var(--foreground)', color: 'var(--background)' } : {}}>{out ? out.text : sofar(live, run.running ? 'waiting…' : '…')}</div>
          {out && run.done && <div className="mono muted" style={{ fontSize: 11 }}>{out.model} · {out.usage.input} tokens in · {out.usage.output} out · {(out.ms / 1000).toFixed(1)} s</div>}
        </div>
      </div>
    </Figure>
  );
}
