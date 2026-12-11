// Phase "Better search": chapter 9 (hybrid + RRF), 13 (reranking), 14 (better chunks), 15 (better questions).
import { useMemo, useState } from 'react';
import { Calls, lastLlm, postLive, type Call } from '../calls.tsx';
import { Bar, ErrorNote, Figure, Range, RunBar, Seg, useRun } from './kit.tsx';
import real from './real.json';

const short = (label: string) => { const parts = [...new Set(label.split(' › '))]; return parts.join(' › ').replace(/^(E-\d+): [^›]*› /, '$1 › '); };

// ---------- 12 · Two lists, one merged list (RRF) ----------
export function Rrf() {
  const [k, setK] = useState(60);
  const run = useRun(3, [1000, 1000, 800]);
  const { dense, keyword } = real.hybrid;
  const merged = useMemo(() => {
    const score = new Map<string, { item: (typeof dense)[number]; s: number; a?: number; b?: number }>();
    dense.forEach((h, i) => score.set(h.id, { item: h, s: 1 / (k + i + 1), a: i + 1 }));
    keyword.forEach((h, i) => { const e = score.get(h.id); if (e) { e.s += 1 / (k + i + 1); e.b = i + 1; } else score.set(h.id, { item: h, s: 1 / (k + i + 1), b: i + 1 }); });
    return [...score.values()].sort((x, y) => y.s - x.s).slice(0, 6);
  }, [k]);
  const List = ({ title, items, at }: { title: string; items: typeof dense; at: number }) => (
    <div className={`card ${run.at < at ? 'faint' : ''}`}><h6>{title}</h6>
      {run.at < at ? <div className="muted" style={{ fontSize: 11.5 }}>…</div> : items.slice(0, 6).map((h, i) => <div key={h.id} className={h.right ? '' : 'faint'} style={{ fontSize: 11.5, display: 'grid', gridTemplateColumns: '18px 1fr', gap: 4, fontWeight: h.right ? 600 : 400, outline: h.right ? '1px solid var(--foreground)' : 'none', borderRadius: 3, padding: '0 3px' }}><span className="mono">{i + 1}</span><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{short(h.label)}</span></div>)}
      {run.at >= at && !items.slice(0, 6).some(h => h.right) && <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>The fix isn't here.</div>}
    </div>
  );
  const place = merged.findIndex(m => m.item.right) + 1;
  return (
    <Figure
      controls={<Range label="k (bigger = a 1st place counts less)" value={k} min={1} max={100} onChange={setK} />}
      caption={!run.done ? <>Question: “{real.hybrid.q}”. Press <b>Search</b> to run both searches, then merge them.</> : <>The fix (<b>boxed</b>) is missing by meaning, 3rd by words. Each chunk scores by its place in each list. Merged, the fix is <b>{place || 'below 6'}</b>{place && place <= 5 ? ': in the top 5' : ': not in the top 5 yet'}.</>}>
      <RunBar stages={['Search by meaning', 'Search by words', 'Merge (RRF)']} run={run} label="Search" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.1fr', gap: 10 }}>
        <List title="By meaning" items={dense} at={1} />
        <List title="By exact words (BM25)" items={keyword} at={2} />
        <div className={`card ${run.done ? 'on' : 'faint'}`}><h6>Merged <span className="muted" style={{ fontWeight: 400 }}>· places in each list</span></h6>
          {!run.done && <div className="muted" style={{ fontSize: 11.5 }}>…</div>}
          {run.done && merged.map((m, i) => (
            <div key={m.item.id} className="rise" style={{ fontSize: 11.5, display: 'grid', gridTemplateColumns: '18px 1fr 54px', gap: 4, fontWeight: m.item.right ? 600 : 400, outline: m.item.right ? '1px solid var(--foreground)' : 'none', borderRadius: 3, padding: '0 3px' }}>
              <span className="mono">{i + 1}</span><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{short(m.item.label)}</span>
              <span className="mono muted" style={{ fontSize: 10 }}>{m.a ?? '–'} + {m.b ?? '–'}</span>
            </div>
          ))}
        </div>
      </div>
    </Figure>
  );
}

// ---------- 12 · BM25: the rarer the word, the more it weighs ----------
// Counted in our database (chunks containing each word, of 2,898).
const CHUNK_COUNT = 2898;
const WORDS: [string, number][] = [['How', 1057], ['do', 5], ['I', 4], ['fix', 907], ['error', 31], ['E', 1828], ['4471', 3]];
const rarity = (n: number) => Math.log(1 + (CHUNK_COUNT - n + 0.5) / (n + 0.5)); // BM25's rarity weight (IDF)

export function WordWeights() {
  const run = useRun(3, [700, 900, 500]);
  const top = Math.max(...WORDS.map(([, n]) => rarity(n)));
  return (
    <Figure
      controls={<RunBar stages={['Split into words', 'Count each word', 'Weigh: rare counts more']} run={run} label="Weigh the words" />}
      caption={run.done ? <><b>4471</b> is in 3 chunks: it says a lot. <b>E</b> is in 1,828: it says little. BM25 only counts; it doesn't understand.</>
        : <>Which word in “{real.hybrid.q}” should count most? Press <b>Weigh the words</b>.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '70px 110px 1fr 40px', gap: '6px 10px', alignItems: 'center', fontSize: 12 }}>
        <span className="lbl">word</span><span className="lbl">chunks with it</span><span className="lbl">weight</span><span />
        {WORDS.map(([w, n]) => (
          <div key={w} style={{ display: 'contents', fontWeight: run.done && n === 3 ? 600 : 400 }}>
            <span>{run.at >= 0 ? <span className="tok">{w}</span> : <span className="muted">…</span>}</span>
            <span className="mono">{run.at >= 1 ? n.toLocaleString('en') : '…'}</span>
            {run.done ? <><Bar value={rarity(n) / top} /><span className="mono">{rarity(n).toFixed(1)}</span></> : <><span /><span /></>}
          </div>
        ))}
      </div>
    </Figure>
  );
}

// ---------- 13 · Fast search finds candidates, the reranker puts the best on top (live) ----------
type Cand = { id: string; label: string; text: string; yes: number };
const RIGHT = real.rerank.candidates.find(c => c.right)!.label; // the chunk that really answers it

export function Rerank() {
  const [data, setData] = useState<{ candidates: Cand[]; calls: Call[] } | null>(null);
  const [calls, setCalls] = useState<Call[]>([]);
  const [error, setError] = useState<string | null>(null);
  const c: Cand[] = data?.candidates ?? real.rerank.candidates;
  const run = useRun(2, [400, 600], at => at !== 0 || !!data || !!error, 0);
  // Scores arrive one by one from the real reranker, as it finishes each chunk.
  const rr = calls.find((x): x is Extract<Call, { kind: 'rerank' }> => x.kind === 'rerank');
  const scored = new Map(rr?.scores.map(x => [x.heading, x.yes]));
  const latest = rr?.scores.at(-1)?.heading;
  const read = scored.size;
  const go = () => {
    setData(null); setCalls([]); setError(null); run.run();
    postLive<{ candidates: Cand[] }>('/api/viz/rerank', { question: real.rerank.q }, setCalls).then(setData, e => setError((e as Error).message));
  };
  const ranked = run.done && !!data;
  const order = ranked ? [...c].sort((a, b) => b.yes - a.yes) : c;
  return (
    <Figure
      controls={<RunBar stages={[`Read question + each chunk${run.at === 0 ? ` (${read}/${c.length})` : ''}`, 'Sort by how sure']} run={{ ...run, run: go }} label="Rerank" />}
      caption={ranked ? <>The reranker read question and chunk <b>together</b>: “does this answer it?” The bar is how sure it is. The fix moves to the top.</>
        : <>Real top 10 from fast search for “{real.rerank.q}”. The model will read only the top 5 (above the line). Press <b>Rerank</b>.</>}
      behind={<Calls calls={calls} />}>
      {error && <ErrorNote error={error} what="reranker" />}
      <div style={{ display: 'grid', gap: 3 }}>
        {order.map((h, i) => (
          <div key={h.id}>
            {i === 5 && <div style={{ borderTop: '1px dashed var(--border-strong)', margin: '6px 0', fontSize: 10.5 }} className="muted">the model doesn't see below here</div>}
            <div className={`rise ${i >= 5 ? 'faint' : ''}`} style={{ display: 'grid', gridTemplateColumns: '18px 1fr 120px 40px', gap: 8, alignItems: 'center', fontSize: 12, fontWeight: ranked && h.label === RIGHT ? 600 : 400, outline: !ranked && h.label === latest ? '1px solid var(--foreground)' : 'none', borderRadius: 4 }}>
              <span className="mono">{i + 1}</span><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{short(h.label)}</span>
              {(() => { const y = ranked ? h.yes : scored.get(h.label); return y === undefined ? <><span /><span className="mono muted">{run.running ? '…' : ''}</span></> : <><Bar value={y} /><span className="mono">{y.toFixed(2)}</span></>; })()}
            </div>
          </div>
        ))}
      </div>
    </Figure>
  );
}

// ---------- 14 · A chunk without its page title: which team? ----------
export function TornPage() {
  const [header, setHeader] = useState(false);
  const run = useRun(2, [900, 600]);
  const rows = real.context.chunks.map(c => ({ ...c, score: header ? c.withHeader : c.plain })).sort((a, b) => b.score - a.score);
  const place = rows.findIndex(r => r.right) + 1;
  return (
    <Figure
      controls={<><Seg value={header ? 'y' : 'n'} onChange={v => { setHeader(v === 'y'); run.reset(); }} options={[['n', 'Embed the text only'], ['y', 'Embed title › heading + text']]} /><RunBar stages={['Compare with 8 chunks', 'Sort']} run={run} label="Search" /></>}
      caption={!run.done ? <>Eight teams' chunks, one question: “{real.context.q}”. Where will Legal's chunk land? Press <b>Search</b>.</> : header ? <>Now each vector knows which team page it came from. Legal's chunk is at place <b>{place}</b>.</>
        : <>Eight chunks say almost the same thing. The team name was in the page title, which we left out. Legal's chunk is at place <b>{place}</b>: a coin toss.</>}>
      <div className="lbl" style={{ marginBottom: 6 }}>Real scores for “{real.context.q}”</div>
      <div style={{ display: 'grid', gap: 3 }}>
        {(run.done ? rows : real.context.chunks.map(c => ({ ...c, score: -1 }))).map(r => (
          <div key={r.header} className="rise" style={{ display: 'grid', gridTemplateColumns: '1fr 120px 40px', gap: 8, alignItems: 'center', fontSize: 12, fontWeight: run.done && r.right ? 600 : 400 }}>
            <span>{header && <span className="muted">{[...new Set(r.header.split(' › '))].join(' › ')} · </span>}{r.text}</span>
            {r.score < 0 ? <><span /><span className="mono muted">…</span></> : <><Bar value={(r.score - 0.6) / 0.25} dim={!r.right} /><span className="mono">{r.score.toFixed(2)}</span></>}
          </div>
        ))}
      </div>
    </Figure>
  );
}

// ---------- 14 · Search small, read big ----------
const SECTION = ['Parental leave is for every parent: birth, adoption or foster care.', 'You qualify after 6 months at Simform.', 'The primary caregiver receives 20 weeks of fully paid leave.', 'Partners receive 4 weeks.', 'Tell HR at least 8 weeks before the leave starts.'];

export function SmallBig() {
  const [big, setBig] = useState(false);
  return (
    <Figure
      controls={<Seg value={big ? 'y' : 'n'} onChange={v => setBig(v === 'y')} options={[['n', 'The model reads the chunk'], ['y', 'The model reads the chunk + its neighbours']]} />}
      caption={big ? <>Search matched the small chunk; the model also gets the text around it.</>
        : <>Question: “Can I take parental leave, and how long?” Small chunks are easy to <b>find</b>, but one sentence leaves out the rest of the rule.</>}>
      <div style={{ display: 'grid', gap: 4 }}>
        {SECTION.map((s, i) => (
          <div key={i} className={`doc ${i === 2 || big ? '' : 'faint'}`} style={{ padding: '5px 9px', outline: i === 2 ? '1px solid var(--foreground)' : 'none' }}>
            {s}{i === 2 && <span className="lbl" style={{ marginLeft: 8 }}>← search found this</span>}
          </div>
        ))}
      </div>
    </Figure>
  );
}

// ---------- 15 · Fix the question before searching (live: ChatGPT really rewrites it, then search runs) ----------
const EARLIER = 'How many vacation days do I get?';
const TOOLS = {
  rewrite: { name: 'Rewrite', typed: 'and for part-timers?', context: `Earlier: “${EARLIER}”`, effect: 'On its own, “and for part-timers?” could mean working hours, pay, anything. The rewrite carries the earlier question along, so search looks for vacation days for part-timers.' },
  multi: { name: 'Several ways', typed: 'What is the training budget?', context: '', effect: 'Each version is searched, and the lists are merged (RRF). The policy may say “learning allowance” where you said “training budget”: one of the versions is likely to use its words.' },
  hyde: { name: 'Fake answer (HyDE)', typed: real.hyde.q, context: '', effect: 'Search uses the made-up answer, not the question. Its details may be wrong, but it is written like a policy, so it lands near the real policy chunk.' },
  split: { name: 'Split', typed: 'How many vacation days do I get, and is there money for a desk at home?', context: '', effect: 'Two searches, so the model gets chunks for both halves, not only for the half with the strongest matches.' },
} as const;

export function QuestionTools({ arg }: { arg?: string }) {
  const [tool, setTool] = useState<keyof typeof TOOLS>((arg as keyof typeof TOOLS) in TOOLS ? (arg as keyof typeof TOOLS) : 'rewrite');
  const t = TOOLS[tool];
  const [data, setData] = useState<{ out: string[]; found: string[]; calls: Call[] } | null>(null);
  const [calls, setCalls] = useState<Call[]>([]);
  const [error, setError] = useState<string | null>(null);
  const run = useRun(2, [1100, 500], at => at !== 0 || !!data || !!error, 0);
  const go = () => {
    setData(null); setCalls([]); setError(null); run.run();
    postLive<{ out: string[]; found: string[] }>('/api/viz/questions', { tool, typed: t.typed, earlier: EARLIER }, setCalls).then(setData, e => setError((e as Error).message));
  };
  const done = run.done && !!data;
  return (
    <Figure
      controls={<>{!arg && <Seg value={tool} onChange={v => { setTool(v); setData(null); setCalls([]); run.reset(); }} options={Object.entries(TOOLS).map(([k, v]) => [k, v.name] as [keyof typeof TOOLS, string])} />}<RunBar stages={['ChatGPT rewrites', 'Search gets']} run={{ ...run, run: go }} /></>}
      caption={done ? t.effect : <>What will search get instead of what they typed? Press <b>Run</b>.</>}
      behind={<Calls calls={calls} />}>
      {error && <ErrorNote error={error} what="ChatGPT account or database" />}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 30px 110px 30px 1.2fr', gap: 8, alignItems: 'center' }} key={tool}>
        <div><div className="lbl">They typed</div><div className="doc" style={{ marginTop: 4 }}>{t.typed}</div>{t.context && <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>{t.context}</div>}</div>
        <span className="muted" style={{ textAlign: 'center' }}>→</span>
        <div className={`card ${run.at === 0 ? 'on' : ''}`} style={{ textAlign: 'center' }}><b>ChatGPT</b><div className="muted" style={{ fontSize: 11 }}>{run.at === 0 ? (lastLlm(calls)?.text ? 'writing…' : lastLlm(calls)?.thinks ? 'thinking…' : 'waiting…') : 'before search'}</div></div>
        <span className="muted" style={{ textAlign: 'center' }}>→</span>
        <div><div className="lbl">Search gets</div>{!done && <div className="doc muted" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{calls.filter(x => x.kind === 'llm').map(x => x.text).filter(Boolean).join('\n') || '…'}</div>}
          {done && data.out.map((o, i) => <div key={i} className="doc rise" style={{ marginTop: 4, animationDelay: `${i * 0.15}s` }}>{o}
            {data.found[i] && <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>best match: {short(data.found[i]!)}</div>}</div>)}
        </div>
      </div>
    </Figure>
  );
}
