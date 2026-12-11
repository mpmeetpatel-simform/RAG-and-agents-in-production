// Chapter 4: the whole RAG system on one page, run for real on Simform's handbook. Every stage shows its own data.
import { useEffect, useState } from 'react';
import { Calls, lastLlm, postLive, type Call, type LlmCall } from '../calls.tsx';
import { Bar, ErrorNote, Figure, RunBar, useRun, VectorStrip } from './kit.tsx';

type Chunk = { id: number; heading: string; text: string; tokens: number; vector: number[]; score: number };
type Pipe = { calls: Call[]; file: { path: string; title: string; raw: string }; chunks: Chunk[]; embedMs: number; question: { text: string; vector: number[]; ms: number }; top: number[]; system: string; user: string };
type Answer = { text: string; model: string; ms: number; usage: { input: number; output: number; reasoning: number }; calls: Call[] };

const STAGES = [
  { name: 'File', module: 'Word, PDF…', lane: 0, what: 'A real Simform file from the shared drive.' },
  { name: 'Read', module: 'clean text', lane: 0, what: 'Read it into clean text, keeping each heading.' },
  { name: 'Cut', module: 'one per heading', lane: 0, what: 'Cut it into pieces (chunks), one per heading.' },
  { name: 'Embed', module: 'text → numbers', lane: 0, what: 'Turn each chunk into 2,560 numbers.' },
  { name: 'Store', module: 'keep them', lane: 0, what: 'Keep text and numbers together. Done once per file.' },
  { name: 'Question', module: 'someone asks', lane: 1, what: 'Someone asks.' },
  { name: 'Embed', module: 'text → numbers', lane: 1, what: 'The same model turns the question into numbers.' },
  { name: 'Search', module: 'closest 3', lane: 1, what: 'Compare with every chunk, keep the closest 3.' },
  { name: 'Prompt', module: 'rules + sources', lane: 1, what: 'Paste the 3 chunks, numbered, in front of the question.' },
  { name: 'LLM', module: 'ChatGPT writes', lane: 1, what: 'ChatGPT reads the prompt and writes.' },
  { name: 'Answer', module: 'with [n]', lane: 1, what: 'An answer from the sources, with [n] pointing at each.' },
];

export function Pipeline() {
  const [q, setQ] = useState('How many vacation days do I get?');
  const [data, setData] = useState<Pipe | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [calls, setCalls] = useState<Call[]>([]);
  // Each stage stays lit 1.5 s; the first waits for the pipeline's data, the LLM stage waits for the answer.
  const live = useRun(STAGES.length, 1500, at => !!error || (at === 0 ? !!data : !!answer), [0, 9]);
  const fail = (e: unknown) => { setError((e as Error).message); live.reset(); };
  const go = () => {
    setData(null); setAnswer(null); setError(null); setPick(null); setCalls([]); live.run();
    postLive<Pipe>('/api/viz/pipeline', { question: q }, setCalls).then(setData, fail);
  };
  // ChatGPT is asked when the LLM stage comes up, so its answer streams in while you watch.
  const asking = live.at === 9 && !!data && !answer && !error;
  useEffect(() => {
    if (!asking || !data) return;
    postLive<Answer>('/api/viz/ask', { system: data.system, messages: [{ role: 'user', content: data.user }], title: 'Asked ChatGPT' }, c => setCalls([...data.calls, ...c]))
      .then(setAnswer, fail);
  }, [asking]);
  const shown = pick ?? Math.min(live.at, STAGES.length - 1);
  const reached = (i: number) => live.done || i <= live.at;
  return (
    <Figure
      controls={<>
        <input className="field" style={{ flex: 1, minWidth: 220 }} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && !live.running && go()} />
        <RunBar stages={[]} run={{ ...live, run: go, back: () => { setPick(null); live.back(); }, next: () => { setPick(null); live.next(); } }} label="Run the whole thing" disabled={!q.trim()} />
      </>}
      caption={live.done ? <>That's all of RAG. Top row: <b>once per file</b>. Bottom row: <b>every question</b>. Click any stage to see its real data.</>
        : <>Real handbook, real models. Press <b>Run the whole thing</b>, or <b>›</b> to go one stage at a time.</>}
      behind={<Calls calls={calls} />}>
      {error && <ErrorNote error={error} what="embedding model or ChatGPT account" />}
      {[0, 1].map(lane => (
        <div key={lane} style={{ marginBottom: 10 }}>
          <div className="lbl" style={{ marginBottom: 5 }}>{lane === 0 ? 'Once per file, before anyone asks' : 'Every question'}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            {STAGES.map((s, i) => s.lane !== lane ? null : (
              <span key={i} style={{ display: 'contents' }}>
                {i > 0 && STAGES[i - 1]!.lane === lane && <span className="muted">→</span>}
                <button onClick={() => reached(i) && setPick(i)} className={`stage-chip ${i === live.at ? 'now' : reached(i) ? 'past' : ''}`}
                  style={{ cursor: reached(i) ? 'pointer' : 'default', outline: pick === i ? '1.5px solid var(--foreground)' : 'none', outlineOffset: 2, display: 'grid', textAlign: 'left', padding: '4px 9px' }}>
                  <span style={{ fontWeight: 600 }}>{s.name}</span><span style={{ fontSize: 10, opacity: 0.75 }}>{s.module}</span>
                </button>
              </span>
            ))}
          </div>
        </div>
      ))}
      <div className="card" style={{ minHeight: 150 }}>
        {shown < 0 ? <span className="muted">Each stage's real data appears here as it runs.</span> : <>
          <h6>{shown + 1}. {STAGES[shown]!.name} <span className="muted" style={{ fontWeight: 400 }}>· {STAGES[shown]!.what}</span></h6>
          <Detail i={shown} data={data} answer={answer} writing={lastLlm(calls)} />
        </>}
      </div>
    </Figure>
  );
}

function Detail({ i, data, answer, writing }: { i: number; data: Pipe | null; answer: Answer | null; writing?: LlmCall }) {
  if (!data) return <span className="muted">working…</span>;
  const { chunks, file } = data;
  const top = data.top.map(id => chunks.find(c => c.id === id)!);
  const small = { fontSize: 12 } as const;
  const clip = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;
  switch (i) {
    case 0: return <div style={small}><b className="mono">{file.path.split('/').pop()}</b> <span className="muted">· a PDF, 2 pages</span><pre className="mono muted" style={{ ...small, whiteSpace: 'pre-wrap', margin: '6px 0 0', maxHeight: 120, overflow: 'hidden' }}>{file.raw}…</pre></div>;
    case 1: return <div style={{ display: 'grid', gap: 3, ...small }}>{chunks.map(c => <div key={c.id} style={clip}><b>{c.heading}</b> <span className="muted">{c.text}</span></div>)}</div>;
    case 2: return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{chunks.map(c => <span key={c.id} className="tok rise" style={{ fontSize: 11 }}>#{c.id} {c.heading} · ≈{c.tokens} tokens</span>)}<div className="muted" style={{ ...small, width: '100%', marginTop: 4 }}>{chunks.length} chunks from one file. Token counts are estimates (about 4 characters each); every model counts a little differently.</div></div>;
    case 3: return <div style={{ display: 'grid', gap: 3, ...small }}>{chunks.slice(0, 5).map(c => <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 8, alignItems: 'center' }}><span style={clip}>#{c.id} {c.heading}</span><VectorStrip values={c.vector} /></div>)}<div className="muted">…and {chunks.length - 5} more. All {chunks.length} took {data.embedMs} ms on your Mac.</div></div>;
    case 4: return <div style={small}><table className="mono" style={{ fontSize: 11, borderCollapse: 'collapse', width: '100%' }}><thead><tr className="muted"><td>id</td><td>heading</td><td>content</td><td>embedding</td></tr></thead><tbody>{chunks.slice(0, 4).map(c => <tr key={c.id}><td>{c.id}</td><td style={clip}>{c.heading}</td><td style={{ ...clip, maxWidth: 200 }}>{c.text}</td><td><VectorStrip values={c.vector} /></td></tr>)}</tbody></table><div className="muted" style={{ marginTop: 4 }}>Here kept in memory. Chapter 4 stores the same rows in Postgres.</div></div>;
    case 5: return <div className="doc" style={{ fontWeight: 600 }}>{data.question.text}</div>;
    case 6: return <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center', ...small }}><span>{data.question.text}</span><VectorStrip values={data.question.vector} /><span className="muted">{data.question.ms} ms. Same model as the chunks, so the numbers can be compared.</span></div>;
    case 7: {
      const sorted = [...chunks].sort((a, b) => b.score - a.score), lo = sorted[sorted.length - 1]!.score - 0.02, hi = sorted[0]!.score;
      return <div style={{ display: 'grid', gap: 2, ...small }}>{sorted.map((c, k) => <div key={c.id}>
        {k === 3 && <div className="muted" style={{ borderTop: '1px dashed var(--border-strong)', margin: '3px 0', fontSize: 10.5 }}>the model reads only the 3 above</div>}
        <div className={k < 3 ? '' : 'faint'} style={{ display: 'grid', gridTemplateColumns: '1fr 120px 44px', gap: 8, alignItems: 'center', fontWeight: k < 3 ? 600 : 400 }}><span style={clip}>#{c.id} {c.heading}</span><Bar value={(c.score - lo) / (hi - lo)} dim={k >= 3} /><span className="mono">{c.score.toFixed(2)}</span></div>
      </div>)}</div>;
    }
    case 8: return <div className="mono" style={{ fontSize: 11.5, whiteSpace: 'pre-wrap', display: 'grid', gap: 6, maxHeight: 260, overflow: 'auto' }}><div><span className="muted">system · </span>{data.system}</div><div><span className="muted">user · </span>{data.user}</div></div>;
    case 9: return answer ? <div className="mono" style={small}>{answer.model} · read {answer.usage.input} tokens · wrote {answer.usage.output}{answer.usage.reasoning ? ` (+${answer.usage.reasoning} thinking)` : ''} · {(answer.ms / 1000).toFixed(1)} s</div> : <div style={{ display: 'grid', gap: 6, ...small }}>
      {writing?.reasoning?.trim() && <div className="muted">thinking: {writing.reasoning.replace(/\*\*/g, '').trim().split('\n').filter(Boolean).join(' · ')}</div>}
      {writing?.text ? <div className="doc">{writing.text}<span className="caret">▍</span></div> : <span className="muted">{writing?.thinks ? 'thinking…' : writing ? 'sent, waiting for the first word…' : 'waiting…'}</span>}
    </div>;
    case 10: return answer ? <div style={{ display: 'grid', gap: 8 }}>
      <div className="doc" style={{ background: 'var(--foreground)', color: 'var(--background)' }}>{answer.text}</div>
      <div style={{ display: 'grid', gap: 2, ...small }}>{top.map((c, k) => <div key={c.id} style={clip}><b className="mono">[{k + 1}]</b> {c.heading} <span className="muted">· {c.text}</span></div>)}</div>
    </div> : <span className="muted">writing…</span>;
  }
  return null;
}
