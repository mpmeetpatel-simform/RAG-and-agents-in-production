// The Playground, one tab per chapter that built something to try. Each tab uses only its own chapter's data:
//   3 · Basic RAG     the chat over collection ch03, filled by chapter 3's loop
//   4 · Job queues    upload anything; workers index it in the background (queue ch04:index, collection ch04);
//                     change, copy or delete files and watch what the worker does; the chat answers from ch04
//   5 · Who can see what   log in as someone; Qdrant and Postgres answer side by side, filter and guard on or off (pg5.tsx)
//   6 · Web agent          the smallest agent: an LLM, a web search, a loop (pg6.tsx)
//   6 · Agentic RAG        SimAI v4: the agent searches Simform's files as the person logged in (pg6.tsx)
import { Copy, Pencil, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Chat, type Chapter, type Hit, type useChat } from './chat.tsx';
import { Range, Seg } from './viz/kit.tsx';
import { AccessPlayground } from './pg5.tsx';
import { AgenticPlayground, WebAgentPlayground } from './pg6.tsx';

type Chats = Record<Chapter, ReturnType<typeof useChat>>;
export type Tab = Chapter | 5 | 'web' | 'rag';

export function Playground({ chapter, chats, onSource }: { chapter: Tab; chats: Chats; onSource: (hit: Hit, n: number) => void }) {
  if (chapter === 5) return <AccessPlayground />;
  if (chapter === 'web') return <WebAgentPlayground />;
  if (chapter === 'rag') return <AgenticPlayground />;
  if (chapter === 3) return <Chat key={3} chat={chats[3]} onSource={onSource} />;
  return (
    <div className="pg4">
      <Files />
      <div className="pg4-chat"><Chat key={4} chat={chats[4]} onSource={onSource} /></div>
    </div>
  );
}

export const PLAYGROUNDS: [string, string][] = [['3', '3 · Basic RAG'], ['4', '4 · Job queues'], ['5', '5 · Who can see what'], ['web', '6 · Web agent'], ['rag', '6 · Agentic RAG']];
const toTab = (v: string) => (/^\d+$/.test(v) ? Number(v) : v) as Tab;
export const PlaygroundPicker = ({ chapter, onChange }: { chapter: Tab; onChange: (c: Tab) => void }) =>
  <Seg value={String(chapter)} options={PLAYGROUNDS} onChange={v => onChange(toTab(v))} />;
// The Playground tabs a chapter built, e.g. chapter 6 → Web agent and Agentic RAG. None for chapters 1–2.
export const playgroundsOf = (n: number): [Tab, string][] =>
  PLAYGROUNDS.filter(([, label]) => label.startsWith(`${n} · `)).map(([v, label]) => [toTab(v), label.slice(label.indexOf('· ') + 2)]);

// ------------------------------------------------------------------ chapter 4: the files and the queue

type Case = 'new' | 'version' | 'copy' | 'same' | 'deleted' | 'empty' | 'failed';
type Last = { case: Case; embedded?: number; copyOf?: string; dropped?: boolean; reason?: string; tries?: number; at: number };
type Row = { name: string; stored: boolean; hash?: string; job?: 'waiting' | 'running' | 'retrying'; deleting?: boolean; last?: Last };
type Snap = {
  counts: { waiting: number; active: number; delayed: number; completed: number; failed: number };
  paused: boolean; workers: number; concurrency: number; chunks: number | null; names: number; files: Row[];
};

const base = (p: string) => p.split('/').pop()!;
const RED = 'oklch(0.6 0.2 25)';
const many = (n: number | undefined, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
/** What the worker last did with a file, in a few words, and the colour of its dot. */
function outcome(r: Row): [string, string] {
  if (r.job) return [`${r.deleting ? 'deleted · ' : ''}${{ waiting: 'waiting in the queue', running: 'a worker has it', retrying: 'failed once, will retry' }[r.job]}`,
    r.job === 'running' ? 'var(--foreground)' : r.job === 'retrying' ? 'var(--warning)' : 'var(--muted-foreground)'];
  const l = r.last;
  if (!l) return ['stored, no job yet', 'var(--muted)'];
  switch (l.case) {
    case 'new': return [`new · ${many(l.embedded, 'chunk', 'chunks')} embedded`, 'var(--success)'];
    case 'version': return [`new version · ${l.embedded} embedded${l.dropped ? ', old chunks dropped' : ''}`, 'var(--success)'];
    case 'copy': return [`copy of ${base(l.copyOf ?? '')} · not embedded`, 'var(--success)'];
    case 'same': return ['unchanged · nothing to do', 'var(--success)'];
    case 'deleted': return [l.dropped === false ? 'deleted · chunks kept, a copy has them' : l.dropped ? 'deleted · chunks removed' : 'deleted', 'var(--muted)'];
    case 'empty': return ['no text found · nothing embedded', 'var(--warning)'];
    case 'failed': return [`failed · ${l.reason} · ${many(l.tries, 'try', 'tries')}`, RED];
  }
}

const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; });

function Files() {
  const [snap, setSnap] = useState<Snap | { error: string } | null>(null);
  const [filter, setFilter] = useState<'all' | 'queue' | 'failed'>('all');
  const [find, setFind] = useState('');
  const [count, setCount] = useState<'100' | '500' | '3000'>('100');
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState<{ name: string; text: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const load = () => fetch('/api/ch4').then(r => r.json()).then(setSnap, () => setSnap({ error: 'The app is unreachable.' }));
  const s = snap && !('error' in snap) ? snap : null;
  const inFlight = s ? s.counts.waiting + s.counts.active + s.counts.delayed : 0;
  useEffect(() => { load(); }, []);
  useEffect(() => { const t = setInterval(load, inFlight ? 800 : 3000); return () => clearInterval(t); }, [inFlight > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (what: Promise<{ queued?: string[] }>, say: (n: number) => string) => {
    try { const r = await what; setNote(say(r.queued?.length ?? 0)); } catch (e) { setNote((e as Error).message); }
    load();
  };
  const queued = (n: number) => `${n.toLocaleString('en')} file${n === 1 ? '' : 's'} stored and queued. The page answered at once; the workers do the rest.`;
  const upload = (files: FileList | null) => {
    if (!files?.length) return;
    const form = new FormData();
    for (const f of files) form.append('files', f);
    act(fetch('/api/ch4/upload', { method: 'POST', body: form })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; }), queued);
  };
  const file = (action: 'again' | 'duplicate' | 'delete', name: string) => act(post('/api/ch4/file', { action, name }),
    () => ({ again: `${base(name)} queued again.`, duplicate: `Saved a copy of ${base(name)}.`, delete: `${base(name)} deleted; a job will remove its chunks.` })[action]);
  const edit = async (name: string) => {
    try { const { text, error } = await fetch(`/api/ch4/file?name=${encodeURIComponent(name)}`).then(r => r.json()); if (error) throw new Error(error); setEditing({ name, text }); }
    catch (e) { setNote((e as Error).message); }
  };

  if (snap && 'error' in snap) return <div className="files-pane"><div className="newline"><span><b>Chapter 4 needs Redis.</b> Start Redis (and the Embedder and Qdrant) on the Setup page. <span className="muted">{snap.error}</span></span></div></div>;
  const c = s?.counts, total = c ? c.waiting + c.active + c.delayed + c.completed + c.failed : 0;
  const rows = (s?.files ?? []).filter(r => (filter === 'all' || (filter === 'queue' ? !!r.job : r.last?.case === 'failed' && !r.job)) && r.name.toLowerCase().includes(find.toLowerCase()));
  const SHOW = 300;

  return (
    <div className="files-pane">
      <div>
        <b>Chapter 4's SimAI</b>
        <div className="muted" style={{ fontSize: 11.5 }}>its own data: files in data/large/ch04 · Redis ch04:… · Qdrant ch04</div>
      </div>

      <div className="fbox">
        <div className="frow-ctl">
          <input ref={picker} type="file" multiple hidden onChange={e => { upload(e.target.files); e.target.value = ''; }} />
          <button className="btn default xs" onClick={() => picker.current?.click()}><Upload />Upload files…</button>
          <button className="btn outline xs" onClick={() => act(post('/api/ch4/seed', { set: 'simform' }), queued)}>Simform's 60 files</button>
        </div>
        <div className="frow-ctl">
          <button className="btn outline xs" onClick={() => act(post('/api/ch4/seed', { set: 'legal', count: Number(count) }), queued)}>Noor's contracts</button>
          <Seg value={count} options={[['100', '100'], ['500', '500'], ['3000', '3,000']]} onChange={setCount} />
        </div>
        {note && <div className="muted" style={{ fontSize: 12 }}>{note}</div>}
      </div>

      {c && <div className="fbox">
        <div className="stats" style={{ gap: 14 }}>
          <div><span>waiting</span><b className="mono">{c.waiting.toLocaleString('en')}</b></div>
          <div><span>running</span><b className="mono">{c.active}</b></div>
          <div><span>to retry</span><b className="mono">{c.delayed}</b></div>
          <div><span>done</span><b className="mono">{c.completed.toLocaleString('en')}</b></div>
          <div><span>failed</span><b className="mono">{c.failed}</b></div>
        </div>
        <div className="bar"><i style={{ width: `${total ? ((c.completed + c.failed) / total) * 100 : 0}%` }} /></div>
        <div className="muted" style={{ fontSize: 12 }}>SimAI holds <b>{s!.names.toLocaleString('en')}</b> files as <b>{s!.chunks === null ? '?' : s!.chunks.toLocaleString('en')}</b> chunks{s!.paused ? ' · paused' : ''} · jobs from the last hour</div>
        <div className="frow-ctl">
          <Range label="jobs at once" value={s!.concurrency} min={1} max={8} onChange={v => act(post('/api/ch4/workers', { concurrency: v }), () => `${v} jobs at once.`)} />
          <button className="btn ghost xs" onClick={() => act(post('/api/ch4/workers', { paused: !s!.paused }), () => (s!.paused ? 'Resumed.' : 'Paused: running jobs finish, no new ones start.'))}>{s!.paused ? 'Resume' : 'Pause'}</button>
          <button className="btn ghost xs" onClick={() => { if (confirm('Reset chapter 4? Its files, queue, file list and chunks go. Other chapters are not touched.')) act(post('/api/ch4/reset', {}), () => 'Chapter 4 is empty again.'); }}>Reset</button>
        </div>
      </div>}

      <div className="frow-ctl">
        <Seg value={filter} options={[['all', `All ${s?.files.length ?? ''}`], ['queue', 'In the queue'], ['failed', 'Failed']]} onChange={setFilter} />
        <input className="input xs" placeholder="Find a file" value={find} onChange={e => setFind(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
      </div>

      <div className="flist">
        {s && !s.files.length && <div className="muted" style={{ padding: 12, fontSize: 12.5 }}>No files yet. Upload some, or start with Simform's 60 files.</div>}
        {rows.slice(0, SHOW).map(r => {
          const [text, color] = outcome(r);
          const idle = r.stored && !r.job;
          return <div key={r.name}>
            <div className={`frow ${r.stored ? '' : 'gone'}`}>
              <i className="fdot" style={{ background: color }} />
              <div style={{ minWidth: 0 }}>
                <div className="fname" title={r.name}>{r.name}</div>
                <div className="muted fwhat">{text}{r.hash ? <span className="mono"> · {r.hash}</span> : null}</div>
              </div>
              {idle && <div className="acts">
                <button className="icon-btn" title="Upload it again (same bytes)" onClick={() => file('again', r.name)}><RefreshCw /></button>
                {/\.(md|txt|html|csv)$/i.test(r.name) && <button className="icon-btn" title="Edit: a new version" onClick={() => edit(r.name)}><Pencil /></button>}
                <button className="icon-btn" title="Save a copy under a new name" onClick={() => file('duplicate', r.name)}><Copy /></button>
                <button className="icon-btn" title="Delete" onClick={() => file('delete', r.name)}><Trash2 /></button>
              </div>}
            </div>
            {editing?.name === r.name && <div className="fedit">
              <textarea value={editing.text} onChange={e => setEditing({ ...editing, text: e.target.value })} spellCheck={false} />
              <div className="frow-ctl">
                <button className="btn default xs" onClick={() => { act(post('/api/ch4/file', { action: 'edit', name: r.name, text: editing.text }), () => `Saved ${base(r.name)}: a new version, queued.`); setEditing(null); }}>Save: a new version</button>
                <button className="btn ghost xs" onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </div>}
          </div>;
        })}
        {rows.length > SHOW && <div className="muted" style={{ padding: 8, fontSize: 12 }}>…and {(rows.length - SHOW).toLocaleString('en')} more. Find a file to narrow it down.</div>}
      </div>
    </div>
  );
}
