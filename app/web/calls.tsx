// Behind the scenes: every model call and search a playground made, exactly as sent and as received.
// The server records them (lib/calls.ts) and streams them while they happen, like core-loop's work log:
// each model call shows its thinking and the tools it asks for as they arrive.
import { ArrowDownUp, Binary, Bot, ChevronDown, ChevronRight, Database, ListTree, LoaderCircle, Wrench } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Call, LlmCall } from '../../lib/calls.ts';
import { highlight } from './highlight.ts';
import { VectorStrip } from './viz/kit.tsx';

export type { Call, LlmCall };

/**
 * POST to a lesson endpoint and watch it work: `onCalls` gets every call as it starts and grows.
 * Resolves with the endpoint's result plus its calls; throws its error (with the calls so far as `.calls`).
 */
export async function postLive<T>(url: string, body: object, onCalls: (calls: Call[]) => void): Promise<T & { calls: Call[] }> {
  const res = await fetch(url, { method: 'POST', body: JSON.stringify({ ...body, live: true }) });
  if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `status ${res.status}`);
  const calls: Call[] = [];
  const now = () => calls.filter(Boolean);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    for (const line of lines.filter(Boolean)) {
      const o = JSON.parse(line);
      if (o.call) calls[o.i] = o.call;
      else if (o.error) { onCalls(now()); throw Object.assign(new Error(o.error), { calls: now() }); }
      else if (o.result) { onCalls(now()); return { ...o.result, calls: now() }; }
    }
    onCalls(now());
  }
  throw new Error('The answer stopped before it was finished.');
}

const secs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
const n = (x: number) => x.toLocaleString('en');
const ICON = { embed: Binary, search: Database, llm: Bot, rerank: ArrowDownUp, tool: Wrench, note: ListTree };

function sub(c: Call) {
  switch (c.kind) {
    case 'embed': return c.model;
    case 'search': return `${c.how} · ${c.rows.length} row${c.rows.length === 1 ? '' : 's'}`;
    case 'llm': return c.state === 'running' ? `${c.model} · ${c.toolCalls?.length ? 'asking for a tool' : c.text ? 'writing…' : c.reasoning || c.thinks ? 'thinking…' : 'waiting for the first word…'}`
      : c.state === 'error' ? `${c.model} · failed`
      : c.usage ? `${c.model} · read ${n(c.usage.input)} tokens, wrote ${n(c.usage.output)}${c.usage.reasoning ? ` (${n(c.usage.reasoning)} thinking)` : ''}` : c.model;
    case 'rerank': return `${c.model} · ${c.scores.length} call${c.scores.length === 1 ? '' : 's'} back`;
    case 'tool': return `${c.name}(${c.input.length > 48 ? c.input.slice(0, 48) + '…' : c.input})`;
    default: return '';
  }
}

/** The newest model call in a list (the one a playground is waiting on), if any. */
export const lastLlm = (calls: Call[]) => calls.filter((c): c is LlmCall => c.kind === 'llm').at(-1);

/** What the latest model call has written so far, for an answer box that fills in live. */
export function sofar(calls: Call[], idle = '…') {
  const c = lastLlm(calls);
  if (c?.text) return c.text;
  if (c?.reasoning?.trim()) return 'thinking: ' + c.reasoning.replace(/\*\*/g, '').trim().split('\n').filter(Boolean).at(-1);
  return c?.thinks ? 'thinking…' : c ? 'waiting for the first word…' : idle;
}

/** A list of calls, one line each; click a line to see what was sent and what came back. */
export function Calls({ calls, empty }: { calls?: Call[]; empty?: ReactNode }) {
  const [open, setOpen] = useState<number[]>([]);
  const toggle = (i: number) => setOpen(o => (o.includes(i) ? o.filter(x => x !== i) : [...o, i]));
  if (!calls?.length) return empty ? <div className="behind muted">{empty}</div> : null;
  const models = calls.filter(c => c.kind === 'llm' || c.kind === 'rerank').length;
  const all = open.length === calls.length;
  return (
    <div className="behind">
      <div className="behind-head">
        <ListTree /><b>Behind the scenes</b>
        <span className="muted">{calls.length} step{calls.length === 1 ? '' : 's'}{models ? ` · ${models} model call${models === 1 ? '' : 's'}` : ''} · {secs(calls.reduce((s, c) => s + c.ms, 0))}</span>
        <button className="btn ghost sm end" onClick={() => setOpen(all ? [] : calls.map((_, i) => i))}>{all ? 'Close all' : 'Open all'}</button>
      </div>
      {calls.map((c, i) => {
        const Icon = ICON[c.kind];
        return <div key={i}>
          <button className="step" onClick={() => toggle(i)}>
            {(c.kind === 'llm' && c.state === 'running') || (c.kind === 'rerank' && c.title.startsWith('Reranker reading')) ? <LoaderCircle className="spin" /> : <Icon />}<span>{c.title}</span><span className="mono muted ellipsis">{sub(c)}</span>
            <span className="end mono">{c.ms ? secs(c.ms) : ''}{open.includes(i) ? <ChevronDown /> : <ChevronRight />}</span>
          </button>
          {c.kind === 'llm' && <Work c={c} />}
          {open.includes(i) && <Detail c={c} />}
        </div>;
      })}
    </div>
  );
}

/** A summary's markdown, plainly: "**Title**" lines in bold, other ** removed. */
export const Thought = ({ text }: { text: string }) => <>{text.split('\n').filter(l => l.trim()).map((l, i) => {
  const title = /^\*\*(.+)\*\*$/.exec(l.trim());
  return title ? <b key={i}>{title[1]}</b> : <p key={i}>{l.replace(/\*\*/g, '')}</p>;
})}</>;

/** What a model call is doing, always visible like core-loop's work log: its thinking, then the tools it asks for. */
function Work({ c }: { c: LlmCall }) {
  const thinking = c.reasoning?.trim();
  const writing = c.state === 'running' && c.text;
  const now = c.state === 'running' && !c.text && !c.toolCalls?.length;
  if (!thinking && !c.thinks && !c.toolCalls?.length && !c.error && !writing) return null;
  return <div className="work">
    {(thinking || c.thinks) && <div className="think"><span className="lbl">{now ? 'Thinking' : 'Thought'}</span>{thinking ? <Thought text={thinking} /> : <span className="muted">{now ? '…' : 'the provider sent no text of it.'}</span>}</div>}
    {c.toolCalls?.map((t, i) => <div key={i} className="mono call">→ {t.name}({JSON.stringify(t.input)})</div>)}
    {writing && <div className="writing">{c.text.length > 400 ? '…' + c.text.slice(-400) : c.text}<span className="caret">▍</span></div>}
    {c.error && <div className="mono">failed: {c.error}</div>}
  </div>;
}

const Line = ({ k, v }: { k: string; v: ReactNode }) => <div className="mono" style={{ fontSize: 11.5 }}><span className="muted">{k}</span> {v}</div>;
const Sql = ({ text }: { text: string }) => <pre className="sql-box" dangerouslySetInnerHTML={{ __html: highlight(text, 'sql') }} />;
const Rows = ({ rows }: { rows: { label: string; score: string; extra?: string }[] }) => (
  <div className="behind-rows">
    {rows.map((r, i) => <div key={i}><span className="mono muted">{i + 1}</span><span className="ellipsis">{r.label}</span><span className="mono">{r.score}</span>{r.extra !== undefined && <span className="mono muted">{r.extra}</span>}</div>)}
  </div>
);
const label = (title: string, heading: string) => [...new Set([title, ...heading.split(' › ')])].join(' › ');

function Detail({ c }: { c: Call }) {
  switch (c.kind) {
    case 'embed': return <div className="tl-detail">
      <Line k="POST" v={c.url} /><Line k="model" v={c.model} />
      <div className="lbl">sent {c.texts.length} text{c.texts.length === 1 ? '' : 's'}</div>
      {c.texts.slice(0, 3).map((t, i) => <pre key={i} className="sql-box">{t}</pre>)}
      {c.texts.length > 3 && <span className="muted">+ {c.texts.length - 3} more</span>}
      <div className="lbl">got back {c.texts.length} × {n(c.dims)} numbers{c.texts.length > 1 ? ' (the first one below)' : ''}</div>
      <VectorStrip values={c.vector} />
    </div>;
    case 'search': return <div className="tl-detail">
      <div className="lbl">sent to Postgres · {c.how}</div>
      {c.settings.map(x => <Sql key={x} text={x + ';'} />)}
      <Sql text={c.sql} />
      <div className="mono muted" style={{ fontSize: 11 }}>{c.params.map((p, i) => `$${i + 1} = ${p}`).join(' · ')}</div>
      <div className="lbl">got back {c.rows.length} row{c.rows.length === 1 ? '' : 's'}{c.rows.length > 1 ? ', best first' : ''}</div>
      <Rows rows={c.rows.slice(0, 10).map(r => ({ label: label(r.title, r.heading), score: r.score.toFixed(2) }))} />
      {c.rows.length > 10 && <span className="muted">+ {c.rows.length - 10} more</span>}
    </div>;
    case 'llm': return <div className="tl-detail">
      <Line k="POST" v={c.url} />
      <Line k="model" v={[c.model, c.account && `account ${c.account}`, c.effort && `effort ${c.effort}`].filter(Boolean).join(' · ')} />
      {c.options && <Line k="options" v={JSON.stringify(c.options)} />}
      {c.tools && <Line k="tools it may call" v={c.tools.join(', ')} />}
      {c.system && <><div className="lbl">system · {n(c.system.length)} characters</div><pre className="sql-box">{c.system}</pre></>}
      {c.messages.map((m, i) => <div key={i}><div className="lbl">{m.role} · {n(m.content.length)} characters</div><pre className="sql-box">{m.content}</pre></div>)}
      <div className="lbl">got back · thinking</div>
      <pre className="sql-box">{c.reasoning?.trim() || (c.state === 'running' ? '…' : c.thinks || c.usage?.reasoning ? 'It thought, but the provider sent no text of it.' : 'None: the stream had no thinking in it.')}</pre>
      {!!c.toolCalls?.length && <><div className="lbl">got back · tool calls (the app runs these, then calls the model again)</div>
        <pre className="sql-box">{c.toolCalls.map(t => `${t.name}(${JSON.stringify(t.input, null, 2)})`).join('\n\n')}</pre></>}
      <div className="lbl">got back · text</div>
      <pre className="sql-box">{c.text || (c.state === 'running' ? '…' : '(none)')}</pre>
      {c.usage && <Line k="cost" v={`read ${n(c.usage.input)} tokens · wrote ${n(c.usage.output)}${c.usage.reasoning ? ` (${n(c.usage.reasoning)} of them thinking)` : ''}, as the provider counted them`} />}
      <Line k="time" v={`${c.firstMs !== undefined ? `first word after ${secs(c.firstMs)} · ` : ''}done after ${secs(c.ms)}`} />
    </div>;
    case 'rerank': return <div className="tl-detail">
      <Line k="POST" v={c.url} /><Line k="model" v={c.model} /><Line k="options" v={JSON.stringify(c.options)} />
      <div className="lbl">sent, for chunk 1 (every chunk gets this prompt with its own text)</div>
      <pre className="sql-box">{c.prompt}</pre>
      <div className="lbl">got back: how sure it is of “yes”, one call per chunk</div>
      <Rows rows={c.scores.map(s => ({ label: label('', s.heading).replace(/^ › /, ''), score: s.yes.toFixed(2), extra: secs(s.ms) }))} />
    </div>;
    case 'tool': return <div className="tl-detail">
      <div className="lbl">input</div>
      {c.name === 'run_sql' ? <Sql text={c.input} /> : <pre className="sql-box">{c.input}</pre>}
      <div className="lbl">output (what the model reads next)</div>
      <pre className="sql-box">{c.output}</pre>
    </div>;
    default: return <div className="tl-detail muted">{c.detail}</div>;
  }
}
