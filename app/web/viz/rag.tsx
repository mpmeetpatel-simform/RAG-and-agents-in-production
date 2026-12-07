// Phase "Basic RAG": chapter 4 (parsing), 03 (chunking), 04 (Postgres), 05 (answers with sources).
import { useMemo, useState } from 'react';
import { Calls, postLive, type Call } from '../calls.tsx';
import { ErrorNote, Figure, Range, RunBar, Seg, useApi, useDrag, useRun } from './kit.tsx';

// ---------- 02 · File in, clean text out: five real Acme files, read the simple way and the clean way (live) ----------
type Block = { text: string; heading: string[]; page?: number };
type Read = { file: string; size: number; naive: string[]; blocks: Block[]; warning: string | null; ms: number };
const FILES: { file: string; kind: string; inside: string; problem: string; fix: string }[] = [
  { file: 'employee-handbook-2026.pdf', kind: 'PDF with text', inside: 'Letters placed on pages. Every page also prints “Acme Corp · …” at the top and “Page 1 of 2” at the bottom.',
    problem: 'The header and page number come along on every page, and sentences break where the line ends.', fix: 'Drop lines repeated on every page, join wrapped lines, guess headings from short lines, remember the page.' },
  { file: 'overtime-policy.pdf', kind: 'Scanned PDF', inside: 'A photo of a printed page. There are no letters in it, only pixels.',
    problem: 'Nothing. A picture has no text to read.', fix: 'OCR: Docling reads the letters in the picture. Slower, so only for PDFs with no text.' },
  { file: 'it-helpdesk-guide.html', kind: 'Intranet page', inside: 'The article, wrapped in a cookie banner, a menu and a footer.',
    problem: 'The cookie banner, menu and footer come out as text. They would show up in search results.', fix: 'Keep only the article’s headings, paragraphs and lists.' },
  { file: 'leave-policy.docx', kind: 'Word document', inside: 'Paragraphs, some styled as headings.',
    problem: 'Headings come out as plain lines. Nothing says which section a rule belongs to.', fix: 'Read the heading styles, and give every paragraph its heading.' },
  { file: 'benefits-overview.xlsx', kind: 'Spreadsheet', inside: 'A table: one header row, then one row per benefit.',
    problem: 'A bare row: “€40 per month” of what, for whom? Only the first row says.', fix: 'Write every row with its column names, so it reads like a sentence.' },
];
const flat = (t: string) => t.replace(/\s+/g, ' ').trim();

export function FileToText() {
  const [i, setI] = useState('0');
  const f = FILES[Number(i)]!;
  const [data, setData] = useState<Read | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRun(3, [700, 1400, 600], !!data || !!error, 0);
  const go = () => {
    setData(null); setError(null); run.run();
    fetch('/api/viz/parse', { method: 'POST', body: JSON.stringify({ file: f.file }) }).then(r => r.json())
      .then(d => (d.error ? setError(d.error) : setData(d)), e => setError(String(e)));
  };
  const clean = data ? data.blocks.map(b => flat(b.text)).join(' ') : '';
  const junk = (line: string) => !clean.includes(flat(line));
  return (
    <Figure
      controls={<>
        <Seg value={i} onChange={v => { setI(v); setData(null); run.reset(); }} options={FILES.map((x, k) => [String(k), x.kind] as [string, string])} />
        <RunBar stages={['Open the file', 'Simple read', 'Clean read']} run={{ ...run, run: go }} label="Read it" />
      </>}
      caption={run.done ? <><b>Fix:</b> {f.fix} Every clean block has the same shape: text, its heading, its page.</> : <>Pick a file and press <b>Read it</b>: first the simple way, then the clean way.</>}>
      {error && <ErrorNote error={error} what={f.kind === 'Scanned PDF' ? 'OCR (Docling)' : 'parser'} />}
      <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1.1fr 1.3fr', gap: 10, alignItems: 'start' }}>
        <div className={`card ${run.at === 0 ? 'on' : ''}`}>
          <h6>The file</h6>
          <div className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{f.file}</div>
          <div className="muted" style={{ fontSize: 11.5 }}>{f.kind}{data ? ` · ${(data.size / 1024).toFixed(0)} KB` : ''}</div>
          <div style={{ fontSize: 12, marginTop: 6 }}>{f.inside}</div>
        </div>
        <div className={`card ${run.at === 1 ? 'on' : ''} ${run.at < 1 ? 'faint' : ''}`}>
          <h6>Simple read</h6>
          {run.at >= 1 && data && <>
            <div className="mono" style={{ fontSize: 11, display: 'grid', gap: 1, maxHeight: 220, overflow: 'auto' }}>
              {!data.naive.length && <span className="muted">(nothing)</span>}
              {data.naive.slice(0, 40).map((l, k) => <div key={k} className="rise" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{junk(l) ? <mark>{l}</mark> : l}</div>)}
            </div>
            <div style={{ fontSize: 12, marginTop: 6 }}><b>Problem:</b> {f.problem}</div>
          </>}
          {run.at === 1 && !data && <span className="muted">reading…</span>}
        </div>
        <div className={`card ${run.at === 2 ? 'on' : ''} ${run.at < 2 ? 'faint' : ''}`}>
          <h6>Clean read {data && run.at >= 2 && <span className="muted" style={{ fontWeight: 400 }}>· {data.blocks.length} blocks · {data.ms} ms</span>}</h6>
          {run.at >= 2 && data && <div style={{ display: 'grid', gap: 5, maxHeight: 250, overflow: 'auto' }}>
            {data.blocks.slice(0, 12).map((b, k) => (
              <div key={k} className="rise" style={{ fontSize: 12 }}>
                <div className="lbl">{[...new Set(b.heading)].join(' › ')}{b.page ? ` · page ${b.page}` : ''}</div>
                <div>{b.text}</div>
              </div>
            ))}
            {data.warning && <div className="muted" style={{ fontSize: 12 }}>{data.warning}</div>}
          </div>}
        </div>
      </div>
    </Figure>
  );
}

// ---------- 03 · Tokens: how models count text (live tokenizer) ----------
export function Tokens() {
  const [text, setText] = useState('Full-time staff get 25 days of annual leave. Self-certify sick days via HR-Connect.');
  const { data, error } = useApi<{ tokens: { id: number; piece: string }[] }>('/api/viz/tokens', { text }, 250);
  const n = data?.tokens.length ?? 0;
  return (
    <Figure
      controls={<input className="field" style={{ flex: 1 }} value={text} onChange={e => setText(e.target.value)} />}
      caption={<><b>{text.length}</b> letters → <b>{n}</b> tokens: about <b>{n ? (text.length / n).toFixed(1) : '–'}</b> letters per token. Rare words and codes break into pieces.</>}>
      {error ? <ErrorNote error={error} what="small LLM" /> : (
        <div className="chip-list">{data?.tokens.map((t, i) => <span key={i} className="tok" title={`token id ${t.id}`}>{t.piece.replace(/ /g, '·')}</span>)}</div>
      )}
    </Figure>
  );
}

// ---------- 03 · Three ways to cut one document ----------
const POLICY = [
  { h: 'How often', t: 'Most roles can work from home up to 3 days a week. Your team agrees which days everyone is in the office.' },
  { h: 'Home office allowance', t: 'New employees get a one-time home office allowance of €300 for a chair, desk or screen. Acme also pays €30 per month towards your internet.' },
  { h: 'Working from abroad', t: 'You may work from another country for up to 20 days per year. You need HR approval before you go, because of tax and insurance rules.' },
  { h: 'Security at home', t: 'Follow the IT Security Policy at home: lock your screen, use the VPN, and never let family use your work laptop.' },
];
const tok = (s: string) => Math.ceil(s.length / 4); // the 4-characters-per-token rule of thumb

function cut(how: 'fixed' | 'sentences' | 'headings', size: number, overlap: number) {
  const chunks: { text: string; heading?: string; overlap?: string }[] = [];
  if (how === 'fixed') {
    const all = POLICY.map(p => p.t).join(' ');
    const step = Math.max(4, (size - overlap) * 4), len = size * 4;
    for (let i = 0; i < all.length; i += step) {
      chunks.push({ text: all.slice(i, i + len), overlap: i > 0 && overlap ? all.slice(i, i + overlap * 4) : undefined });
      if (i + len >= all.length) break;
    }
  } else if (how === 'sentences') {
    const sentences = POLICY.flatMap(p => p.t.match(/[^.]+\./g)!.map(s => s.trim()));
    let cur: string[] = [];
    for (const s of sentences) {
      if (cur.length && tok([...cur, s].join(' ')) > size) { chunks.push({ text: cur.join(' ') }); cur = []; }
      cur.push(s);
    }
    if (cur.length) chunks.push({ text: cur.join(' ') });
  } else {
    for (const p of POLICY) {
      if (tok(p.t) <= size) { chunks.push({ heading: p.h, text: p.t }); continue; }
      const sentences = p.t.match(/[^.]+\./g)!.map(s => s.trim());
      let cur: string[] = [];
      for (const s of sentences) { if (cur.length && tok([...cur, s].join(' ')) > size) { chunks.push({ heading: p.h, text: cur.join(' ') }); cur = []; } cur.push(s); }
      if (cur.length) chunks.push({ heading: p.h, text: cur.join(' ') });
    }
  }
  return chunks;
}

export function Chunker() {
  const [how, setHow] = useState<'fixed' | 'sentences' | 'headings'>('fixed');
  const [size, setSize] = useState(30), [overlap, setOverlap] = useState(6);
  const chunks = useMemo(() => cut(how, size, overlap), [how, size, overlap]);
  const broken = chunks.filter(c => !/[.!?]$/.test(c.text.trim()) || /^[a-z]/.test(c.text.trim())).length;
  const mixed = how === 'sentences' ? chunks.filter(c => POLICY.filter(p => p.t.split('.').some(s => s.trim().length > 10 && c.text.includes(s.trim()))).length > 1).length : 0;
  return (
    <Figure
      controls={<>
        <Seg value={how} onChange={setHow} options={[['fixed', 'Fixed size'], ['sentences', 'Sentences'], ['headings', 'Headings']]} />
        <Range label="Max size" value={size} min={15} max={80} onChange={setSize} show={v => `${v} tok`} />
        {how === 'fixed' && <Range label="Overlap" value={overlap} min={0} max={Math.floor(size / 2)} onChange={setOverlap} show={v => `${v} tok`} />}
      </>}
      caption={<><b>{chunks.length}</b> chunks from Acme's Remote Work Policy.{' '}
        {how === 'fixed' && <><b>{broken}</b> start or end mid-sentence{overlap ? '; the highlighted start is the overlap, repeated from the chunk before' : ''}.</>}
        {how === 'sentences' && <>Whole sentences, but <b>{mixed}</b> {mixed === 1 ? 'chunk mixes' : 'chunks mix'} two sections.</>}
        {how === 'headings' && <>Each chunk is one section, with its heading. Short sections make short chunks.</>}</>}>
      <div style={{ display: 'grid', gap: 6 }}>
        {chunks.map((c, i) => (
          <div key={`${how}-${i}`} className="doc rise" style={{ display: 'grid', gridTemplateColumns: '28px 1fr 52px', gap: 8, alignItems: 'start' }}>
            <span className="mono muted">#{i + 1}</span>
            <span>{c.heading && <b>{c.heading}: </b>}{c.overlap ? <><mark>{c.overlap}</mark>{c.text.slice(c.overlap.length)}</> : c.text}</span>
            <span className="mono muted" style={{ textAlign: 'right' }}>{tok(c.text)} tok</span>
          </div>
        ))}
      </div>
    </Figure>
  );
}

// ---------- 05 · What the model actually receives, and what comes back (live) ----------
type Src = { id: number; title: string; heading: string; page: number | null; content: string; score: number; used: boolean };
type Meta = { text: string; model: string; account: string; ms: number; firstMs?: number; usage: { input: number; output: number; reasoning: number } };
const ANATOMY = ['Search Postgres', 'Build the prompt', 'Send to the model', 'Stream the answer', 'Link [n] to sources'];

export function Anatomy() {
  const [q, setQ] = useState('How many vacation days do I get, and can I carry some over?');
  const [prompt, setPrompt] = useState<{ system: string; user: string; sources: Src[] } | null>(null);
  const [left, setLeftOut] = useState<number[]>([]);
  const [text, setText] = useState('');
  const [meta, setMeta] = useState<Meta | null>(null);
  const [first, setFirst] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(-1);
  const [hover, setHover] = useState<number | null>(null);
  const [calls, setCalls] = useState<Call[]>([]);
  const go = async () => {
    setText(''); setMeta(null); setFirst(null); setError(null); setCalls([]); setAt(0);
    try {
      const p = await postLive<{ system: string; user: string; sources: Src[] }>('/api/viz/prompt', { question: q, exclude: left }, setCalls);
      setPrompt(p); setAt(1);
      await new Promise(r => setTimeout(r, 1200));
      setAt(2);
      // The answer arrives in the live call: thinking first (if any), then the text, piece by piece.
      const m = await postLive<Meta>('/api/viz/ask', { system: p.system, messages: [{ role: 'user', content: p.user }], title: 'Asked ChatGPT' }, c => {
        setCalls([...p.calls, ...c]);
        const llm = c.find(x => x.kind === 'llm');
        if (llm?.kind === 'llm' && llm.text) { setText(llm.text); setFirst(llm.firstMs ?? null); setAt(x => Math.max(x, 3)); }
      });
      setText(m.text); setFirst(m.firstMs ?? null); setMeta(m); setAt(5);
    } catch (e) { setError((e as Error).message); setAt(-1); }
  };
  const run = { at, idle: at < 0, running: at >= 0 && at < 5, done: at >= 5, run: go, reset: () => setAt(-1), next: () => {} };
  const used = prompt?.sources.filter(s => s.used) ?? [];
  const asked = `Question: ${q}`;
  const parts = prompt ? [['system prompt', prompt.system.length], ['sources', prompt.user.length - asked.length], ['question', asked.length]] as [string, number][] : [];
  const total = parts.reduce((a, [, n]) => a + n, 0);
  const toggle = (id: number) => setLeftOut(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id]));
  return (
    <Figure
      controls={<>
        <input className="field" style={{ flex: 1, minWidth: 220 }} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && !run.running && go()} />
        <RunBar stages={ANATOMY} run={run} label="Ask" disabled={!q.trim()} />
      </>}
      caption={run.done ? <>That's all the model got: rules, sources, question. Untick a source and ask again: it says <b>I don't know</b> instead of guessing.</>
        : <>Press <b>Ask</b>: search Postgres, build the prompt, send it, and watch the answer arrive.</>}
      behind={<Calls calls={calls} />}>
      {error && <ErrorNote error={error} what="database, embedding model or ChatGPT account" />}
      <div className="grid2" style={{ alignItems: 'start', gridTemplateColumns: '1.15fr 1fr' }}>
        <div className={`card ${at === 1 || at === 2 ? 'on' : ''} ${at < 1 && !prompt ? 'faint' : ''}`}>
          <h6>What the model receives</h6>
          {!prompt ? <span className="muted">…</span> : <div style={{ display: 'grid', gap: 8, fontSize: 12 }}>
            <div style={{ display: 'flex', height: 10, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border)' }} title="Share of characters">
              {parts.map(([name, n], i) => <i key={name} style={{ width: `${(n / total) * 100}%`, background: 'var(--foreground)', opacity: [0.35, 0.8, 1][i] }} />)}
            </div>
            <div className="mono muted" style={{ fontSize: 11 }}>{parts.map(([name, n]) => `${name} ${n.toLocaleString('en')}`).join(' · ')} characters{meta ? ` · the provider counted ${meta.usage.input.toLocaleString('en')} tokens in all` : ''}</div>
            <div><div className="lbl">system</div><div className="mono" style={{ fontSize: 11, whiteSpace: 'pre-wrap' }}>{prompt.system}</div></div>
            <div><div className="lbl">user · sources (untick to leave one out next time)</div>
              {prompt.sources.map(s => {
                const n = used.indexOf(s) + 1;
                return (
                  <label key={s.id} className={`doc ${s.used ? '' : 'faint'}`} style={{ display: 'grid', gridTemplateColumns: '16px 26px 1fr', gap: 4, marginTop: 4, padding: '4px 8px', cursor: 'pointer', outline: hover && hover === n ? '1.5px solid var(--foreground)' : 'none' }}>
                    <input type="checkbox" checked={!left.includes(s.id)} onChange={() => toggle(s.id)} disabled={run.running} />
                    <b className="mono">{s.used ? `[${n}]` : '–'}</b>
                    <span><b>{[...new Set(s.heading.split(' › '))].join(' › ')}{s.page ? `, page ${s.page}` : ''}</b> <span className="muted">{s.content.length.toLocaleString('en')} characters · score {s.score.toFixed(2)}</span>
                      <div style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{s.content}</div></span>
                  </label>
                );
              })}
            </div>
            <div><div className="lbl">user · question</div><div className="mono" style={{ fontSize: 11.5 }}>Question: {q}</div></div>
          </div>}
        </div>
        <div className={`card ${at >= 3 ? 'on' : ''} ${at < 2 ? 'faint' : ''}`}>
          <h6>What comes back</h6>
          <div className="doc" style={{ minHeight: 60, ...(text ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>
            {text ? text.split(/(\[\d+\])/).map((part, i) => {
              const m = part.match(/^\[(\d+)\]$/);
              return m ? <b key={i} className="mono" style={{ cursor: 'help', textDecoration: 'underline dotted' }} onMouseEnter={() => setHover(Number(m[1]))} onMouseLeave={() => setHover(null)}>{part}</b> : <span key={i}>{part}</span>;
            }) : <span className="muted">{at === 2 ? 'waiting for the first word…' : '…'}</span>}
            {at === 3 && <span> ▍</span>}
          </div>
          {first !== null && <div className="mono muted" style={{ fontSize: 11, marginTop: 6 }}>first word after {(first / 1000).toFixed(1)} s{meta ? ` · done after ${(meta.ms / 1000).toFixed(1)} s` : ' · still writing'}</div>}
          {meta && <div className="mono" style={{ fontSize: 11, marginTop: 4 }}>{meta.model} · read {meta.usage.input} tokens · wrote {meta.usage.output}{meta.usage.reasoning ? ` (${meta.usage.reasoning} of them thinking)` : ''}</div>}
          {meta && <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>Hover a <b>[n]</b> to see which source it came from.</div>}
        </div>
      </div>
    </Figure>
  );
}
