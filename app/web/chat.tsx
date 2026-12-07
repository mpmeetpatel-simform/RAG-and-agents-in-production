// The playground (chapter 4 on) and the documents browser (chapter 4).
import {
  ArrowDownUp, ArrowUp, Binary, Bot, Brain, Building2, Database, Check, ChevronDown, ChevronRight, File, Files, ListTree, LoaderCircle, Merge, Search, Sparkles, UserRound, X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TRY, NEW_FEATURE, UNLOCK, type Feature } from './features.ts';
import { highlight } from './highlight.ts';
import { VectorStrip } from './viz/kit.tsx';
import { Thought } from './calls.tsx';

export type Hit = { id: number; path: string; title: string; heading: string; page: number | null; content: string; score: number; status?: string };
type StepData = { id: string; label: string; detail?: string; ms?: number; state: 'running' | 'done'; hidden?: boolean };
type Query = { label: string; sql: string; settings: string[]; params: unknown[] };
type Inside = {
  embedding?: { model: string; vector: number[] };
  query?: { mode: string; queries: Query[]; merge: string | null; rerank: string | null };
  prompt?: { system: string; history: { role: string; content: string }[]; user: string };
  usage?: { model: string; account: string; effort: string; input: number; output: number; reasoning: number; firstMs: number | null; ms: number };
  thinking?: string;                                                        // the thinking text, exactly as the provider streams it ('' = it thinks, no text yet)
  thinkingNow?: boolean;                                                    // between reasoning-start and reasoning-end
  thinkMs?: number;                                                         // how long it thought, in total
  tools?: { id: string; name: string; input: unknown; output?: unknown }[];  // agent mode: each tool call, exactly
};
type Message =
  | { role: 'user'; text: string }
  | ({ role: 'assistant'; text: string; steps: Record<string, StepData>; sources: Hit[]; error?: string; done: boolean } & Inside);
type Settings = { mode: 'dense' | 'hybrid' | 'rerank' | 'agentic'; account: string; model: string; effort: string; k: number; tenant: string; asHr: boolean };
type ModelInfo = { id: string; name: string; contextWindow: number | null; efforts: string[] };
type Details = { default: string; accounts: { account: string; models: ModelInfo[] }[] };
type Usage = { account: string; plan: string | null; meters: { id: string; label: string; unit: string; percentUsed?: number; remaining?: number; resetAt?: number }[] }[];

/** Chat state lives in App, so switching tabs doesn't lose the conversation. */
export function useChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [settings, setSettings] = useState<Settings>({ mode: 'dense', account: '', model: '', effort: '', k: 5, tenant: 'acme', asHr: false });
  const [busy, setBusy] = useState(false);

  async function send(question: string, has: (f: Feature) => boolean, mode = settings.mode, who?: { tenant: string; groups: string[] }) {
    const history = messages.filter(m => m.role === 'user' || !m.error).map(m => ({ role: m.role, content: m.text }));
    const reply: Extract<Message, { role: 'assistant' }> = { role: 'assistant', text: '', steps: {}, sources: [], done: false };
    setMessages(prev => [...prev, { role: 'user', text: question }, reply]);
    setBusy(true);
    const update = (patch: Partial<typeof reply>) => { Object.assign(reply, patch); setMessages(prev => [...prev.slice(0, -1), { ...reply }]); };
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          question, history, mode, account: settings.account, model: settings.model, effort: settings.effort, k: settings.k,
          rewrite: has('rewrite'), production: has('production'),
          ...(has('tenant') ? (who ?? { tenant: settings.tenant, groups: settings.asHr ? ['hr'] : [] }) : {}),
        }),
      });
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
          else if (part.type === 'tool-input-available') update({ tools: [...(reply.tools ?? []), { id: part.toolCallId, name: part.toolName, input: part.input }] });
          else if (part.type === 'tool-output-available') update({ tools: (reply.tools ?? []).map(t => (t.id === part.toolCallId ? { ...t, output: part.output } : t)) });
          else if (part.type === 'error') update({ error: part.errorText ?? 'Something went wrong' });
        }
      }
    } catch (e) {
      update({ error: (e as Error).message });
    }
    update({ done: true });
    setBusy(false);
  }
  return { messages, settings, setSettings, busy, send, clear: () => setMessages([]),
    /** Open a module's Try it: empty chat, composer at that module's defaults (the model you picked stays). */
    startModule: (d: Partial<Settings>) => { setMessages([]); setSettings(prev => ({ ...prev, ...d })); } };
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

const MODES = [
  { id: 'dense', name: 'Dense', icon: Binary, feature: 'playground' },
  { id: 'hybrid', name: 'Hybrid', icon: Merge, feature: 'hybrid' },
  { id: 'rerank', name: 'Hybrid + rerank', icon: ArrowDownUp, feature: 'rerank' },
  { id: 'agentic', name: 'Agent', icon: Bot, feature: 'agentic' },
] as const;
const TENANTS = ['acme', 'globex', 'initech'];

export function Chat({ chat, has, current, onSource, scope }: { chat: ChatState; has: (f: Feature) => boolean; current: number; onSource: (hit: Hit, n: number) => void; scope?: { module: string; title: string } }) {
  const [input, setInput] = useState('');
  const [pop, setPop] = useState<'' | 'models' | 'modes' | 'tenants' | 'effort' | 'k'>('');
  const [models, setModels] = useState<Details | { error: string } | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [status, setStatus] = useState<Record<string, boolean>>({});
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [closed, setClosed] = useState<number[]>([]); // timelines the user folded away; all start open
  const bottom = useRef<HTMLDivElement>(null);
  const { settings: s, setSettings } = chat;

  useEffect(() => { fetch('/api/status').then(r => r.json()).then(setStatus); fetch('/api/models/details').then(r => r.json()).then(setModels); }, []);
  // The account's limits, read again after every answer.
  useEffect(() => { if (!chat.busy) fetch('/api/usage').then(r => r.json()).then(u => !u.error && setUsage(u), () => {}); }, [chat.busy]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [chat.messages]);
  useEffect(() => { const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.('.pop, .chip')) setPop(''); }; addEventListener('click', close); return () => removeEventListener('click', close); }, []);

  const modes = MODES.filter(m => has(m.feature));
  const mode = modes.find(m => m.id === s.mode) ?? modes[0]!;
  const fresh = (Object.keys(NEW_FEATURE) as Feature[]).find(f => UNLOCK[f] === current && !dismissed.includes(f));
  const guide = scope ? TRY[current] : undefined;
  // An example sets the composer the way its module needs, then asks.
  const ask = (q: string, set?: { mode?: Settings['mode']; tenant?: string; asHr?: boolean }) => {
    const eff = { ...s, ...set };
    if (set) setSettings(eff);
    chat.send(q, has, eff.mode, { tenant: eff.tenant, groups: eff.asHr ? ['hr'] : [] });
  };
  const submit = () => { const q = input.trim(); if (!q || chat.busy) return; setInput(''); chat.send(q, has, mode.id); };
  const details = models && !('error' in models) ? models : null;
  const chosen = details?.accounts.flatMap(a => a.models).find(m => m.id === (s.model || details.default));
  const modelLabel = s.model || `Auto (${details?.default ?? '…'})`;
  const efforts = chosen?.efforts ?? [];
  const fmtK = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
  const dots: [string, string, boolean][] = [
    ['embedder', 'Embedder', true], ['chat', 'ChatGPT', true], ['postgres', 'Postgres', has('postgres')], ['redis', 'Redis', has('redis')], ['reranker', 'Reranker', has('rerank')],
  ];

  return (
    <>
      <div className="scroll"><div className="col chat-col">
        {scope && guide && <>
          <div className="guide">
            <div className="lbl">Try these, in order</div>
            {guide.examples.map((ex, i) => <div key={i} className="ex">
              <div className="ex-q">{ex.steps.map((q, n) => <button key={q} className="btn outline xs" disabled={chat.busy || (n > 0 && chat.messages.length === 0)} onClick={() => ask(q, ex.set)}>{ex.steps.length > 1 ? `${n + 1}. ` : ''}{q}</button>)}</div>
              <div className="ex-look">{ex.set && <span className="mono">{[ex.set.mode && MODES.find(m => m.id === ex.set!.mode)?.name, ex.set.tenant && ex.set.tenant[0]!.toUpperCase() + ex.set.tenant.slice(1), ex.set.asHr !== undefined && (ex.set.asHr ? 'as HR' : 'as employee')].filter(Boolean).join(' · ')} → </span>}{ex.look}</div>
            </div>)}
          </div>
        </>}
        {chat.messages.length === 0 && !guide && (
          <div className="empty">
            <p>Ask Acme's documents something. Every answer shows how it was found.</p>
            <div className="examples" style={{ justifyContent: 'center' }}>
              {['How many vacation days do I get?', 'Can I work from Spain for a month?', 'How is overtime paid?', 'Who do I call if my laptop is stolen?'].map(q =>
                <button key={q} className="btn outline xs" onClick={() => chat.send(q, has, mode.id)}>{q}</button>)}
            </div>
          </div>
        )}
        {chat.messages.map((m, i) => m.role === 'user'
          ? <div key={i} className="user-bubble"><div>{m.text}</div></div>
          : <div key={i}>
              <Timeline msg={m} open={!closed.includes(i)} onToggle={() => setClosed(closed.includes(i) ? closed.filter(x => x !== i) : [...closed, i])} timing versions={has('versions')} onSource={onSource} />
              {m.error
                ? <p className="err">{m.error}</p>
                : <div className={`answer ${m.done ? '' : 'typing'}`}><AnswerText text={m.text} onCite={n => m.sources[n - 1] && onSource(m.sources[n - 1]!, n)} /></div>}
              {m.done && !m.error && <>
                <div className="sources">{[...new Map(m.sources.map((h, n) => [h.path, n] as const))].filter(([, n]) => m.text.includes(`[${n + 1}]`)).map(([path, n]) =>
                  <button key={path} className="source" onClick={() => onSource(m.sources[n]!, n + 1)}><File />{path.split('/').pop()}</button>)}</div>
                <div className="stats mono">{m.steps.total?.ms && <span>{(m.steps.total.ms / 1000).toFixed(1)} sec</span>}
                  {has('latency') && m.steps.search?.ms && <span>search {Math.round(m.steps.search.ms)} ms</span>}</div>
              </>}
            </div>)}
        <div ref={bottom} />
      </div></div>

      <div className="col composer-wrap">
        {fresh && <div className="newline rise"><span><b>New:</b> {NEW_FEATURE[fresh]}</span><button className="icon-btn" onClick={() => setDismissed([...dismissed, fresh])} title="Got it"><X /></button></div>}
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
        {pop === 'k' && <div className="pop open modes"><div className="group">Chunks the model reads</div>
          {[3, 5, 8, 10].map(n => <div key={n} className="opt" onClick={() => { setSettings({ ...s, k: n }); setPop(''); }}>
            <span className="name">{n} chunks<span className="id mono">{n === 5 ? 'what the course uses' : n < 5 ? 'less to read, may miss the answer' : 'more context, more tokens'}</span></span>{s.k === n && <span className="end"><Check /></span>}</div>)}
        </div>}
        {pop === 'modes' && <div className="pop open modes"><div className="group">Retrieval mode</div>
          {modes.map(m => <div key={m.id} className="opt" onClick={() => { setSettings({ ...s, mode: m.id }); setPop(''); }}>
            <span className="tile"><m.icon /></span><span className="name">{m.name}</span>{mode.id === m.id && <span className="end"><Check /></span>}</div>)}
        </div>}
        <div className="composer">
          {has('tenant') && <div className="strip" style={{ position: 'relative' }}>
            {TENANTS.map(t => <button key={t} className={`chip ${s.tenant === t ? '' : 'muted'}`} onClick={() => setSettings({ ...s, tenant: t })}>
              {s.tenant === t && <Building2 />}{t[0]!.toUpperCase() + t.slice(1)}</button>)}
            <button className={`chip ${s.asHr ? '' : 'muted'}`} onClick={() => setSettings({ ...s, asHr: !s.asHr })}><UserRound />{s.asHr ? 'as HR' : 'as employee'}</button>
          </div>}
          <textarea placeholder={`Ask ${has('tenant') ? 'your' : "Acme's"} documents…`} value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} />
          <div className="toolbar">
            <button className="chip" onClick={() => setPop(pop === 'models' ? '' : 'models')}><span className="brandtile">G</span>{modelLabel}<ChevronDown /></button>
            {efforts.length > 0 && <button className="chip" onClick={() => setPop(pop === 'effort' ? '' : 'effort')}>Effort: {s.effort || 'default'}</button>}
            {modes.length > 1 && <button className="chip" onClick={() => setPop(pop === 'modes' ? '' : 'modes')}><mode.icon />{mode.name}</button>}
            {s.mode !== 'agentic' && <button className="chip" onClick={() => setPop(pop === 'k' ? '' : 'k')}>Reads {s.k} chunks</button>}
            <div className="right">
              {chat.messages.length > 0 && <button className="btn ghost xs muted" onClick={chat.clear}>New chat</button>}
              <button className="send" onClick={submit} disabled={chat.busy}>{chat.busy ? <LoaderCircle className="spin" /> : <ArrowUp />}</button>
            </div>
          </div>
        </div>
        <div className="status mono">{dots.filter(([, , on]) => on).map(([id, name]) =>
          <span key={id} title={status[id] ? 'running' : 'not running: start it in Setup'}><span className={`dot ${status[id] === false ? 'warn' : ''}`} />{name}</span>)}</div>
        {usage && <div className="status mono">{usage.flatMap(a => a.meters.filter(m => m.unit === 'percent').map(m => (
          <span key={a.account + m.id} title={m.resetAt ? `resets ${new Date(m.resetAt).toLocaleString()}` : ''}>
            {a.account}{a.plan ? ` · ${a.plan}` : ''} · {m.label}: <span className="meter" style={{ width: 60, display: 'inline-block', verticalAlign: 'middle' }}><i style={{ width: `${m.percentUsed ?? 0}%` }} /></span> {m.percentUsed ?? 0}% used{m.resetAt ? ` · resets ${new Date(m.resetAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}
          </span>)))}</div>}
      </div>
    </>
  );
}

function Timeline({ msg, open, onToggle, timing, versions, onSource }: {
  msg: Extract<Message, { role: 'assistant' }>; open: boolean; onToggle: () => void; timing: boolean; versions: boolean; onSource: (hit: Hit, n: number) => void;
}) {
  // A running answer step says only what the stream shows: text has started, or not yet.
  const real = Object.values(msg.steps).filter(s => !s.hidden).map(s => (s.id === 'answer' && s.state === 'running' ? { ...s, label: msg.text ? 'Writing' : 'Waiting for the first word' } : s));
  const writing = !!msg.text || msg.done;
  const now = !!msg.thinkingNow && !msg.done;
  const thought: StepData | null = msg.thinking !== undefined ? { id: 'thinking', label: now ? 'Thinking' : 'Thought', detail: msg.thinking.trim() ? 'as the provider sent it' : now ? '' : 'no text sent', ms: now ? undefined : msg.thinkMs, state: now ? 'running' : 'done' } : null;
  const at = real.findIndex(s => s.id === 'answer');
  const steps = thought ? (at < 0 ? [...real, thought] : [...real.slice(0, at), thought, ...real.slice(at)]) : real;
  const docs = new Set(msg.sources.map(h => h.path)).size;
  const running = steps.find(s => s.state === 'running');
  const [folded, setFolded] = useState<string[]>([]); // every stage starts unfolded: everything visible
  const fold = (id: string) => setFolded(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]));
  const icon = (id: string) => (id === 'thinking' ? <Brain /> : id.startsWith('search') ? <Search /> : id.startsWith('sql') ? <Database /> : id === 'rewrite' ? <Sparkles /> : id === 'embed' ? <Binary /> : id === 'answer' ? <Bot /> : <ListTree />);
  // The chunks list sits under the (last) search step. The agent may search several times.
  const chunksAt = steps.filter(s => s.id.startsWith('search')).at(-1)?.id;
  return (
    <>
      <button className="tl-head" onClick={onToggle}>
        {running ? <LoaderCircle className="spin" /> : <ListTree />}
        {running ? `${running.label}…` : `Searched ${docs} document${docs === 1 ? '' : 's'}`}<span className="muted">· {steps.length} steps · behind the scenes</span>
        <span className="end mono">{timing && msg.steps.total?.ms ? `${(msg.steps.total.ms / 1000).toFixed(2)}s ` : ''}{open ? <ChevronDown /> : <ChevronRight />}</span>
      </button>
      {open && <div className="tl-body">
        {steps.map(s => <div key={s.id}>
          <button className="step" onClick={() => fold(s.id)}>
            {s.state === 'running' ? <LoaderCircle className="spin" /> : icon(s.id)}<span className="verb">{s.label}</span><span className="mono muted">{s.detail}</span>
            <span className="end mono">{timing && s.ms !== undefined ? `${Math.round(s.ms)} ms` : ''}{folded.includes(s.id) ? <ChevronRight /> : <ChevronDown />}</span>
          </button>
          {!folded.includes(s.id) && <StepDetail id={s.id} msg={msg} />}
          {s.id === chunksAt && !folded.includes(s.id) && msg.sources.length > 0 && <div className="chunks">
            {msg.sources.map((h, n) => <div key={`${n}-${h.id}`} className="chunk" onClick={() => onSource(h, n + 1)}>
              <span className="n">{n + 1}</span>
              <div><span className="doc">{h.path.split('/').pop()}</span>{versions && h.status && <span className="v">{h.status}</span>}<div className="path">{h.heading}{h.page ? ` · p.${h.page}` : ''}</div></div>
              <div className="score"><div className="meter"><i style={{ width: `${Math.max(0, Math.min(1, h.score)) * 100}%` }} /></div><span className="mono muted">{Number(h.score).toFixed(2)}</span></div>
            </div>)}
          </div>}
        </div>)}
      </div>}
    </>
  );
}

const chars = (t: string) => t.length.toLocaleString('en');

/** What one stage of an answer really did: the vector, the SQL, the prompt, the model call. */
function StepDetail({ id, msg }: { id: string; msg: Extract<Message, { role: 'assistant' }> }) {
  if (id === 'thinking' && msg.thinking !== undefined) return <div className="tl-detail think-detail">{msg.thinking.trim() ? <Thought text={msg.thinking} /> : <span className="muted">{msg.thinkingNow && !msg.done ? 'The model is thinking…' : 'The model thought, but the provider sent no text of it.'}</span>}
    <span className="muted">Shown exactly as the provider streamed it. Some send all of the thinking, some a summary, some nothing.{msg.usage?.reasoning ? ` The provider counted ${msg.usage.reasoning.toLocaleString('en')} thinking tokens.` : ''}</span></div>;
  const tool = /^(sql|search)-\d+$/.exec(id);
  if (tool) {
    // Agent mode: the exact call the model asked for, and what it got back.
    const name = tool[1] === 'sql' ? 'run_sql' : 'search_documents';
    const nth = Object.keys(msg.steps).filter(k => k.startsWith(tool[1] + '-')).indexOf(id);
    const t = (msg.tools ?? []).filter(x => x.name === name)[nth];
    if (t) {
      const input = (t.input as { query?: string })?.query ?? JSON.stringify(t.input);
      const output = typeof t.output === 'string' ? t.output : JSON.stringify(t.output, null, 1);
      return <div className="tl-detail">
        <div className="lbl">the model asked for {name}(…)</div>
        {name === 'run_sql' ? <pre className="sql-box" dangerouslySetInnerHTML={{ __html: highlight(input, 'sql') }} /> : <pre className="sql-box">{input}</pre>}
        <div className="lbl">the app ran it; the model reads this next</div>
        <pre className="sql-box">{output ?? '…'}</pre>
      </div>;
    }
  }
  if (id === 'embed' && msg.embedding) return <div className="tl-detail">
    <VectorStrip values={msg.embedding.vector} />
    <span className="muted">The question as {msg.embedding.vector.length.toLocaleString('en')} numbers, from {msg.embedding.model}. Every chunk was turned into numbers by the same model, so they can be compared.</span>
  </div>;
  if (id === 'search' && msg.query) return <div className="tl-detail">
    {msg.query.queries.map(q => {
      const dense = q.label.includes('meaning');
      const values = dense ? ['the question vector above', ...q.params.map(p => JSON.stringify(p))] : q.params.map(p => JSON.stringify(p));
      return <div key={q.label}>
        <div className="lbl">{q.label}</div>
        {q.settings.map(x => <pre key={x} className="sql-box" dangerouslySetInnerHTML={{ __html: highlight(x + ';', 'sql') }} />)}
        <pre className="sql-box" dangerouslySetInnerHTML={{ __html: highlight(q.sql, 'sql') }} />
        <div className="mono muted" style={{ fontSize: 11 }}>{values.map((p, i) => '$' + (i + 1) + ' = ' + p).join(' · ')}</div>
      </div>;
    })}
    {msg.query.merge && <span className="muted">{msg.query.merge}.</span>}
    {msg.query.rerank && <span className="muted">{msg.query.rerank}.</span>}
    <span className="muted">These {msg.sources.length} came back, best first:</span>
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

// ---------- Chapter 4: what's in the database ----------
export function Documents() {
  const [docs, setDocs] = useState<{ id: number; path: string; title: string; chunks: number }[] | { error: string } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [chunks, setChunks] = useState<{ id: number; n: number; heading: string; page: number | null; content: string }[]>([]);
  useEffect(() => { fetch('/api/documents').then(r => r.json()).then(setDocs); }, []);
  const toggle = async (id: number) => { if (open === id) return setOpen(null); setOpen(id); setChunks(await (await fetch(`/api/documents/${id}`)).json()); };
  if (!docs) return null;
  if ('error' in docs) return <div className="empty">Can't reach Postgres: {docs.error}</div>;
  const total = docs.reduce((n, d) => n + d.chunks, 0);
  return (
    <div className="scroll"><div className="col results">
      <h1>Documents</h1>
      <p className="muted" style={{ margin: '0 0 18px' }}>{docs.length} documents, {total} chunks in Postgres. Click one to see its chunks.</p>
      <div className="frame">
        {docs.map(d => <div key={d.id}>
          <button className="doc-row" onClick={() => toggle(d.id)}><span><Files style={{ verticalAlign: -2, marginRight: 8 }} />{d.path}</span><span className="mono muted">{d.chunks} chunks</span>{open === d.id ? <ChevronDown /> : <ChevronRight />}</button>
          {open === d.id && chunks.map(c => <div key={c.id} className="doc-chunk"><div className="h">#{c.n + 1} {c.heading}{c.page ? ` · p.${c.page}` : ''}</div><p>{c.content}</p></div>)}
        </div>)}
      </div>
    </div></div>
  );
}
