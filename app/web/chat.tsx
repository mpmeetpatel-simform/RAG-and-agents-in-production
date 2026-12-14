// The playground's chat: basic RAG (chapter 3). Ask Simform's documents; every answer shows how it was found:
// the question's vector, the search, the prompt, the model call. Each chapter's tab has its own chat,
// over its own collection (ch03, ch04). The store menu picks where it searches: Qdrant, or the same chunks
// in Postgres + pgvector (lib/pgcopy.ts).
import { ArrowUp, Binary, Bot, Brain, Check, ChevronDown, ChevronRight, Database, File, ListTree, LoaderCircle, Search, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { highlight } from './highlight.ts';
import { VectorStrip } from './viz/kit.tsx';
import { Thought } from './calls.tsx';

export type Hit = { id: number; path: string; title: string; heading: string; page: number | null; content: string; score: number };
type StepData = { id: string; label: string; detail?: string; ms?: number; state: 'running' | 'done'; hidden?: boolean };
type Inside = {
  embedding?: { model: string; vector: number[] };
  query?: { store: Store; url: string; body: string };                      // the search request, as sent
  prompt?: { system: string; history: { role: string; content: string }[]; user: string };
  usage?: { model: string; account: string; effort: string; input: number; output: number; reasoning: number; firstMs: number | null; ms: number };
  thinking?: string;                                                        // the thinking text, exactly as the provider streams it ('' = it thinks, no text yet)
  thinkingNow?: boolean;                                                    // between reasoning-start and reasoning-end
  thinkMs?: number;                                                         // how long it thought, in total
};
type Message =
  | { role: 'user'; text: string }
  | ({ role: 'assistant'; text: string; steps: Record<string, StepData>; sources: Hit[]; error?: string; done: boolean } & Inside);
type Store = 'qdrant' | 'postgres';
type Settings = { account: string; model: string; effort: string; store: Store };
/** Where the chat can search. Both hold the same chunks and vectors. */
const STORES: [Store, string, string][] = [
  ['qdrant', 'Qdrant', 'a vector database: what chapters 3 and 4 build'],
  ['postgres', 'Postgres + pgvector', 'a SQL database with vectors added: the same chunks, copied from Qdrant'],
];
type ModelInfo = { id: string; name: string; contextWindow: number | null; efforts: string[] };
type Details = { default: string; accounts: { account: string; models: ModelInfo[] }[] };
type Usage = { account: string; plan: string | null; meters: { id: string; label: string; unit: string; percentUsed?: number; remaining?: number; resetAt?: number }[] }[];

/** Leo's questions, from the story: each one shows something basic RAG does. Chapter 4's: whatever was uploaded, Noor's contracts too. */
const EXAMPLES: Record<Chapter, string[]> = {
  3: ['How many vacation days do I get?', 'We’re having a baby in May. How long can I take?', 'When do I need a doctor’s note?', 'Can I bring my dog to the office?'],
  4: ['Who supplies Simform’s laptops, and how fast?', 'What does Oakpoint Media supply to Simform?', 'How many vacation days do I get?'],
};
export type Chapter = 3 | 4;

/** Chat state lives in App, so switching pages doesn't lose the conversation. */
export function useChat(chapter: Chapter = 3) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [settings, setSettings] = useState<Settings>({ account: '', model: '', effort: '', store: 'qdrant' });
  const [busy, setBusy] = useState(false);

  async function send(question: string) {
    const history = messages.filter(m => m.role === 'user' || !m.error).map(m => ({ role: m.role, content: m.text }));
    const reply: Extract<Message, { role: 'assistant' }> = { role: 'assistant', text: '', steps: {}, sources: [], done: false };
    setMessages(prev => [...prev, { role: 'user', text: question }, reply]);
    setBusy(true);
    const update = (patch: Partial<typeof reply>) => { Object.assign(reply, patch); setMessages(prev => [...prev.slice(0, -1), { ...reply }]); };
    try {
      const res = await fetch('/api/chat', { method: 'POST', body: JSON.stringify({ chapter, question, history, ...settings }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? res.statusText);
      // The AI SDK's UI message stream: server-sent events, one JSON object per "data:" line.
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '', thinkFrom = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const events = buffer.split('\n\n');
        buffer = events.pop()!;
        for (const event of events) {
          const data = event.replace(/^data: /, '');
          if (!data || data === '[DONE]') continue;
          const part = JSON.parse(data);
          if (part.type === 'data-step') update({ steps: { ...reply.steps, [part.data.id]: part.data } });
          else if (part.type === 'data-sources') update({ sources: part.data });
          else if (part.type === 'data-embedding') update({ embedding: part.data });
          else if (part.type === 'data-query') update({ query: part.data });
          else if (part.type === 'data-prompt') update({ prompt: part.data });
          else if (part.type === 'data-usage') update({ usage: part.data });
          else if (part.type === 'text-delta') update({ text: reply.text + (part.delta ?? part.textDelta ?? '') });
          else if (part.type === 'reasoning-start') { thinkFrom = performance.now(); update({ thinking: reply.thinking ? reply.thinking + '\n\n' : '', thinkingNow: true }); }
          else if (part.type === 'reasoning-end') update({ thinkingNow: false, thinkMs: (reply.thinkMs ?? 0) + performance.now() - thinkFrom });
          else if (part.type === 'reasoning-delta') update({ thinking: (reply.thinking ?? '') + (part.delta ?? '') });
          else if (part.type === 'error') update({ error: part.errorText ?? 'Something went wrong' });
        }
      }
    } catch (e) {
      update({ error: (e as Error).message });
    }
    update({ done: true });
    setBusy(false);
  }
  return { chapter, messages, settings, setSettings, busy, send, clear: () => setMessages([]) };
}
type ChatState = ReturnType<typeof useChat>;

/** Turn the answer into paragraphs and lists, with [n] as clickable citations. */
function AnswerText({ text, onCite }: { text: string; onCite: (n: number) => void }) {
  const inline = (line: string) => line.split(/(\[\d+\](?:\[\d+\])*|\*\*[^*]+\*\*|`[^`]+`)/g).map((bit, i) => {
    if (/^\[\d+\]/.test(bit)) return [...bit.matchAll(/\[(\d+)\]/g)].map(m => <button key={`${i}-${m[1]}`} className="cite" onClick={() => onCite(Number(m[1]))}>{m[1]}</button>);
    if (bit.startsWith('**')) return <strong key={i}>{bit.slice(2, -2)}</strong>;
    if (bit.startsWith('`')) return <code key={i}>{bit.slice(1, -1)}</code>;
    return bit;
  });
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>); list = []; };
  for (const line of text.split('\n')) {
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) list.push(line.replace(/^\s*([-*]|\d+\.)\s+/, ''));
    else { flush(); if (line.trim()) blocks.push(<p key={blocks.length}>{inline(line)}</p>); }
  }
  flush();
  return <>{blocks}</>;
}

/** Are Simform's files in Qdrant? If not, index them from here (read → cut → embed → store), one file at a time. */
function IndexCard({ store, onDone }: { store: { chunks: number; files: number } | { error: string } | null; onDone: () => void }) {
  const [run, setRun] = useState<{ n: number; last?: string; chunks?: number; ocr?: boolean; error?: string; done?: boolean } | null>(null);
  if (!store) return null;
  if ('error' in store) return <div className="newline"><span><b>Qdrant isn't running.</b> Start it (and the Embedder) on the Setup page, then come back.</span></div>;
  if (store.chunks > 0 && !run) return null;
  const start = async () => {
    setRun({ n: 0 });
    const res = await fetch('/api/index', { method: 'POST' });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '', n = 0, ocr = false;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split('\n'); buffer = lines.pop()!;
      for (const l of lines.filter(Boolean)) {
        const e = JSON.parse(l);
        if (e.kind === 'start') ocr = e.ocr;
        if (e.kind === 'file') setRun({ n: ++n, last: `${e.status} · ${e.path}${e.chunks ? ` · ${e.chunks} chunks` : ''}`, ocr });
        if (e.kind === 'done') { setRun({ n, chunks: e.chunks, ocr, done: true }); onDone(); }
        if (e.kind === 'error') setRun({ n, error: e.error, ocr });
      }
    }
  };
  return <div className="newline" style={{ display: 'grid', gap: 8 }}>
    {!run && <span style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
      <span><b>Simform's {store.files} files aren't in Qdrant yet.</b> Read, cut and embed them once, then ask.</span>
      <button className="btn default xs" onClick={start}>Index them</button></span>}
    {run && !run.done && !run.error && <span>Indexing {run.n} of {store.files}… <span className="mono muted">{run.last}</span></span>}
    {run && !run.done && !run.error && <div className="meter"><i style={{ width: `${(run.n / store.files) * 100}%` }} /></div>}
    {run?.done && <span><b>Done:</b> {run.chunks} chunks in Qdrant.{run.ocr ? '' : ' Docling was off, so the scanned PDF was skipped.'}</span>}
    {run?.error && <span className="err">{run.error}</span>}
  </div>;
}

export function Chat({ chat, onSource }: { chat: ChatState; onSource: (hit: Hit, n: number) => void }) {
  const [input, setInput] = useState('');
  const [pop, setPop] = useState<'' | 'models' | 'effort' | 'store'>('');
  const [models, setModels] = useState<Details | { error: string } | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [status, setStatus] = useState<Record<string, boolean>>({});
  const [store, setStore] = useState<{ chunks: number; files: number } | { error: string } | null>(null);
  const [opened, setOpened] = useState<number[]>([]); // timelines the user opened; all start closed
  const bottom = useRef<HTMLDivElement>(null);
  const { settings: s, setSettings } = chat;
  const loadStore = chat.chapter === 4
    ? () => fetch('/api/ch4').then(r => r.json()).then(d => setStore(d.error ? { error: d.error } : { chunks: d.chunks ?? 0, files: d.names }), () => setStore({ error: 'unreachable' }))
    : () => fetch('/api/index').then(r => r.json()).then(setStore, () => setStore({ error: 'unreachable' }));

  useEffect(() => { fetch('/api/status').then(r => r.json()).then(setStatus); fetch('/api/models/details').then(r => r.json()).then(setModels); loadStore(); }, []);
  // The account's limits, read again after every answer.
  // Chapter 4's store changes while workers run: read its size again every few seconds.
  useEffect(() => { if (chat.chapter !== 4) return; const t = setInterval(loadStore, 3000); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!chat.busy) fetch('/api/usage').then(r => r.json()).then(u => !u.error && setUsage(u), () => {}); }, [chat.busy]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [chat.messages]);
  useEffect(() => { const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.('.pop, .chip')) setPop(''); }; addEventListener('click', close); return () => removeEventListener('click', close); }, []);

  const submit = () => { const q = input.trim(); if (!q || chat.busy) return; setInput(''); chat.send(q); };
  const details = models && !('error' in models) ? models : null;
  const chosen = details?.accounts.flatMap(a => a.models).find(m => m.id === (s.model || details.default));
  const modelLabel = s.model || `Auto (${details?.default ?? '…'})`;
  const efforts = chosen?.efforts ?? [];
  const fmtK = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
  const dots: [string, string][] = [['embedder', 'Embedder'], ['qdrant', 'Qdrant'], ...(s.store === 'postgres' ? [['postgres', 'Postgres'] as [string, string]] : []),
    ...(chat.chapter === 4 ? [['redis', 'Redis'] as [string, string]] : []), ['chat', 'ChatGPT']];

  return (
    <>
      <div className="scroll"><div className="col chat-col">
        {chat.messages.length === 0 && (
          <div className="empty">
            <p>{chat.chapter === 4 ? 'Ask what chapter 4’s SimAI holds: whatever was uploaded on the left. Delete or change a file, then ask again.' : 'Ask Simform’s documents, the way Leo would. Every answer shows how it was found.'}</p>
            <div className="examples" style={{ justifyContent: 'center' }}>
              {EXAMPLES[chat.chapter].map(q => <button key={q} className="btn outline xs" disabled={chat.busy} onClick={() => chat.send(q)}>{q}</button>)}
            </div>
          </div>
        )}
        {chat.messages.map((m, i) => m.role === 'user'
          ? <div key={i} className="user-bubble"><div>{m.text}</div></div>
          : <div key={i}>
              {Object.values(m.steps).some(x => !x.hidden) && <Timeline msg={m} open={opened.includes(i)} onToggle={() => setOpened(opened.includes(i) ? opened.filter(x => x !== i) : [...opened, i])} onSource={onSource} />}
              {m.error
                ? <p className="err">{m.error}</p>
                : <div className={`answer ${m.done ? '' : 'typing'}`}><AnswerText text={m.text} onCite={n => m.sources[n - 1] && onSource(m.sources[n - 1]!, n)} /></div>}
              {m.done && !m.error && <>
                <div className="sources">{[...new Map(m.sources.map((h, n) => [h.path, n] as const))].filter(([, n]) => m.text.includes(`[${n + 1}]`)).map(([path, n]) =>
                  <button key={path} className="source" onClick={() => onSource(m.sources[n]!, n + 1)}><File />{path.split('/').pop()}</button>)}</div>
                <div className="stats mono">{m.steps.total?.ms && <span>{(m.steps.total.ms / 1000).toFixed(1)} sec</span>}</div>
              </>}
            </div>)}
        <div ref={bottom} />
      </div></div>

      <div className="col composer-wrap">
        {chat.chapter === 3 && <IndexCard store={store} onDone={loadStore} />}
        {pop === 'models' && <div className="pop open models">
          <div className="opt" onClick={() => { setSettings({ ...s, account: '', model: '' }); setPop(''); }}>
            <span className="tile"><Sparkles /></span><span className="name">Auto<span className="id mono">first mini model, rotate accounts</span></span>{!s.model && <span className="end"><Check /></span>}</div>
          {models && 'error' in models && <div className="group">{models.error}</div>}
          {details?.accounts.map(({ account, models: list }) => <div key={account}>
            <div className="group">ChatGPT · {account}</div>
            {list.map(m => <div key={m.id} className="opt" onClick={() => { setSettings({ ...s, account, model: m.id, effort: m.efforts.includes(s.effort) ? s.effort : '' }); setPop(''); }}>
              <span className="tile"><span className="brandtile">G</span></span>
              <span className="name">{m.name}<span className="id mono">{m.id}{m.contextWindow ? ` · reads up to ${fmtK(m.contextWindow)} tokens` : ''}{m.efforts.length ? ` · effort ${m.efforts.join(', ')}` : ''}</span></span>
              {s.model === m.id && s.account === account && <span className="end"><Check /></span>}</div>)}
          </div>)}
        </div>}
        {pop === 'effort' && <div className="pop open modes"><div className="group">Reasoning effort: how long it thinks before answering</div>
          {['', ...efforts].map(e => <div key={e} className="opt" onClick={() => { setSettings({ ...s, effort: e }); setPop(''); }}>
            <span className="name">{e || 'Default'}<span className="id mono">{e === '' ? "the model's own choice" : e === 'low' ? 'fastest' : e === 'max' || e === 'xhigh' ? 'slowest, most careful' : ''}</span></span>{s.effort === e && <span className="end"><Check /></span>}</div>)}
        </div>}
        {pop === 'store' && <div className="pop open stores"><div className="group">Where SimAI searches</div>
          {STORES.map(([id, name, what]) => <div key={id} className="opt" onClick={() => { setSettings({ ...s, store: id }); setPop(''); }}>
            <span className="tile"><Database /></span><span className="name">{name}<span className="id mono">{what}</span></span>{s.store === id && <span className="end"><Check /></span>}</div>)}
        </div>}
        <div className="composer">
          <textarea placeholder="Ask Simform's documents…" value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} />
          <div className="toolbar">
            <button className="chip" onClick={() => setPop(pop === 'models' ? '' : 'models')}><span className="brandtile">G</span>{modelLabel}<ChevronDown /></button>
            {efforts.length > 0 && <button className="chip" onClick={() => setPop(pop === 'effort' ? '' : 'effort')}>Effort: {s.effort || 'default'}</button>}
            <button className="chip" onClick={() => setPop(pop === 'store' ? '' : 'store')}><Database />{STORES.find(([id]) => id === s.store)![1]}<ChevronDown /></button>
            <div className="right">
              {chat.messages.length > 0 && <button className="btn ghost xs muted" onClick={chat.clear}>New chat</button>}
              <button className="send" onClick={submit} disabled={chat.busy}>{chat.busy ? <LoaderCircle className="spin" /> : <ArrowUp />}</button>
            </div>
          </div>
        </div>
        <div className="status mono">{dots.map(([id, name]) =>
          <span key={id} title={status[id] ? 'running' : 'not running: start it in Setup'}><span className={`dot ${status[id] === false ? 'warn' : ''}`} />{name}{id === 'qdrant' && store && !('error' in store) ? ` · ${store.chunks} chunks` : ''}</span>)}</div>
        {usage && <div className="status mono">{usage.flatMap(a => a.meters.filter(m => m.unit === 'percent').map(m => (
          <span key={a.account + m.id} title={m.resetAt ? `resets ${new Date(m.resetAt).toLocaleString()}` : ''}>
            {a.account}{a.plan ? ` · ${a.plan}` : ''} · {m.label}: <span className="meter" style={{ width: 60, display: 'inline-block', verticalAlign: 'middle' }}><i style={{ width: `${m.percentUsed ?? 0}%` }} /></span> {m.percentUsed ?? 0}% used{m.resetAt ? ` · resets ${new Date(m.resetAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}
          </span>)))}</div>}
      </div>
    </>
  );
}

function Timeline({ msg, open, onToggle, onSource }: { msg: Extract<Message, { role: 'assistant' }>; open: boolean; onToggle: () => void; onSource: (hit: Hit, n: number) => void }) {
  // A running answer step says only what the stream shows: text has started, or not yet.
  const real = Object.values(msg.steps).filter(s => !s.hidden).map(s => (s.id === 'answer' && s.state === 'running' ? { ...s, label: msg.text ? 'Writing' : 'Waiting for the first word' } : s));
  const now = !!msg.thinkingNow && !msg.done;
  const thought: StepData | null = msg.thinking !== undefined ? { id: 'thinking', label: now ? 'Thinking' : 'Thought', detail: msg.thinking.trim() ? 'as the provider sent it' : now ? '' : 'no text sent', ms: now ? undefined : msg.thinkMs, state: now ? 'running' : 'done' } : null;
  const at = real.findIndex(s => s.id === 'answer');
  const steps = thought ? (at < 0 ? [...real, thought] : [...real.slice(0, at), thought, ...real.slice(at)]) : real;
  const docs = new Set(msg.sources.map(h => h.path)).size;
  const running = steps.find(s => s.state === 'running');
  const [shown, setShown] = useState<string[]>([]); // stages the user opened; every stage starts closed
  // While the model thinks, its thinking shows live; once it's done it folds away again (unless the reader opened it).
  const isOpen = open || now, isShown = (id: string) => shown.includes(id) || (id === 'thinking' && now);
  const fold = (id: string) => setShown(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]));
  const icon = (id: string) => (id === 'thinking' ? <Brain /> : id === 'search' ? <Search /> : id === 'embed' ? <Binary /> : id === 'answer' ? <Bot /> : <ListTree />);
  return (
    <>
      <button className="tl-head" onClick={onToggle}>
        {running ? <LoaderCircle className="spin" /> : <ListTree />}
        {running ? `${running.label}…` : `Found in ${docs} document${docs === 1 ? '' : 's'}`}<span className="muted">· {steps.length} steps · behind the scenes</span>
        <span className="end mono">{msg.steps.total?.ms ? `${(msg.steps.total.ms / 1000).toFixed(2)}s ` : ''}{isOpen ? <ChevronDown /> : <ChevronRight />}</span>
      </button>
      {isOpen && <div className="tl-body">
        {steps.map(s => <div key={s.id}>
          <button className="step" onClick={() => fold(s.id)}>
            {s.state === 'running' ? <LoaderCircle className="spin" /> : icon(s.id)}<span className="verb">{s.label}</span><span className="mono muted">{s.detail}</span>
            <span className="end mono">{s.ms !== undefined ? `${Math.round(s.ms)} ms` : ''}{isShown(s.id) ? <ChevronDown /> : <ChevronRight />}</span>
          </button>
          {isShown(s.id) && <StepDetail id={s.id} msg={msg} />}
          {s.id === 'search' && isShown(s.id) && msg.sources.length > 0 && <div className="chunks">
            {msg.sources.map((h, n) => <div key={`${n}-${h.id}`} className="chunk" onClick={() => onSource(h, n + 1)}>
              <span className="n">{n + 1}</span>
              <div><span className="doc">{h.path.split('/').pop()}</span><div className="path">{h.heading}{h.page ? ` · p.${h.page}` : ''}</div></div>
              <div className="score"><div className="meter"><i style={{ width: `${Math.max(0, Math.min(1, h.score)) * 100}%` }} /></div><span className="mono muted">{Number(h.score).toFixed(2)}</span></div>
            </div>)}
          </div>}
        </div>)}
      </div>}
    </>
  );
}

const chars = (t: string) => t.length.toLocaleString('en');

/** What one stage of an answer really did: the vector, the search request, the prompt, the model call. */
function StepDetail({ id, msg }: { id: string; msg: Extract<Message, { role: 'assistant' }> }) {
  if (id === 'thinking' && msg.thinking !== undefined) return <div className="tl-detail think-detail">{msg.thinking.trim() ? <Thought text={msg.thinking} /> : <span className="muted">{msg.thinkingNow && !msg.done ? 'The model is thinking…' : 'The model thought, but the provider sent no text of it.'}</span>}
    <span className="muted">Shown exactly as the provider streamed it. Some send all of the thinking, some a summary, some nothing.{msg.usage?.reasoning ? ` The provider counted ${msg.usage.reasoning.toLocaleString('en')} thinking tokens.` : ''}</span></div>;
  if (id === 'embed' && msg.embedding) return <div className="tl-detail">
    <VectorStrip values={msg.embedding.vector} />
    <span className="muted">The question as {msg.embedding.vector.length.toLocaleString('en')} numbers, from {msg.embedding.model}. Every chunk was turned into numbers by the same model, so they can be compared.</span>
  </div>;
  if (id === 'search' && msg.query) return <div className="tl-detail">
    <div className="lbl">{msg.query.url}</div>
    <pre className="sql-box" dangerouslySetInnerHTML={{ __html: highlight(msg.query.body, msg.query.store === 'postgres' ? 'sql' : 'json') }} />
    <span className="muted">{msg.query.store === 'postgres' ? 'Postgres' : 'Qdrant'} compares the question's vector with every chunk's (cosine) and sends back the {msg.sources.length} nearest, best first:</span>
  </div>;
  if (id === 'prompt' && msg.prompt) return <div className="tl-detail">
    <div className="lbl">system · {chars(msg.prompt.system)} characters</div>
    <pre className="sql-box">{msg.prompt.system}</pre>
    {msg.prompt.history.length > 0 && <>
      <div className="lbl">earlier messages · {msg.prompt.history.length}, {chars(msg.prompt.history.map(h => h.content).join(''))} characters</div>
      <pre className="sql-box">{msg.prompt.history.map(h => h.role + ': ' + h.content).join('\n\n')}</pre>
    </>}
    <div className="lbl">user · numbered sources + the question · {chars(msg.prompt.user)} characters</div>
    <pre className="sql-box">{msg.prompt.user}</pre>
    <span className="muted">{msg.usage ? `The provider counted ${msg.usage.input.toLocaleString('en')} tokens for all of this.` : 'Token count: the provider reports it with the answer.'}</span>
  </div>;
  if (id === 'answer' && msg.usage) {
    const u = msg.usage;
    return <div className="tl-detail mono" style={{ fontSize: 11.5 }}>
      <span>{u.model} · account {u.account} · effort {u.effort}</span>
      <span>read {u.input.toLocaleString('en')} tokens · wrote {u.output.toLocaleString('en')}{u.reasoning ? ` (${u.reasoning.toLocaleString('en')} of them thinking)` : ''}, as the provider counted them</span>
      <span>first word after {u.firstMs === null ? '–' : (u.firstMs / 1000).toFixed(1) + ' s'} · done after {(u.ms / 1000).toFixed(1)} s</span>
    </div>;
  }
  return null;
}
