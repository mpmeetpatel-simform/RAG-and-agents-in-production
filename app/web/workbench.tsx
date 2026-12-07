// The step workbench: the code, what it printed, and the real database and queues it works on, live.
import { Key, Link2, Lock, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { highlightLines, langOf } from './highlight.ts';
import { VectorStrip } from './viz/kit.tsx';

type Column = { name: string; type: string; key?: 'pk' | 'fk'; ref?: string };
type Table = { name: string; rows: number; rls: boolean; columns: Column[]; indexes: { name: string; kind: string }[] };
export type DbSnap = { tables: Table[]; extensions: string[] };
type Queue = { name: string; waiting: number; active: number; retrying: number; done: number; failed: number };
export type QueueSnap = Queue[];

/** Fetch once, and again every `ms` while `live`. */
function usePoll<T>(url: string, live: boolean, ms = 800) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    const get = () => fetch(url).then(async r => { const j = await r.json(); if (stop) return; if (r.ok) { setData(j); setError(null); } else setError(j.error); }).catch(e => !stop && setError(String(e)));
    get();
    const t = live ? setInterval(get, ms) : undefined;
    return () => { stop = true; clearInterval(t); };
  }, [url, live]);
  return { data, error };
}

// ---------- The code ----------
export function CodeView({ folder, file }: { folder: string; file: string }) {
  const [text, setText] = useState('');
  useEffect(() => { fetch(`/api/source/${folder}/${file}`).then(r => r.text()).then(setText); }, [folder, file]);
  return (
    <div className="pane">
      <div className="pane-head"><span>The code</span><span className="mono muted">{file}</span></div>
      <pre className="code">{highlightLines(text, langOf(file)).map((html, i) => (
        <div key={i}><span className="ln">{i + 1}</span><span dangerouslySetInnerHTML={{ __html: html || ' ' }} /></div>
      ))}</pre>
    </div>
  );
}

// ---------- The database: tables, columns, keys, indexes, rows ----------
/** Postgres types in plain words; the real type shows on hover. */
const plainType = (t: string) =>
  /^vector\((\d+)\)/.test(t) ? `vector · ${Number(t.match(/\d+/)![0]).toLocaleString('en')} numbers`
  : /\[\]$/.test(t) ? 'list of text' : /int|serial|numeric|double|real/.test(t) ? 'number' : /json/.test(t) ? 'JSON'
  : /timestamp|date/.test(t) ? 'date & time' : /bool/.test(t) ? 'yes / no' : 'text';
const n = (x: number) => x.toLocaleString('en');

export function DbView({ live, before, folder, file, only }: { live: boolean; before?: DbSnap; folder: string; file?: string; only?: string[] }) {
  const m = folder.slice(0, 2); // the database as it is at this module
  const { data, error } = usePoll<DbSnap>(`/api/db?m=${m}`, live, 1000);
  const [picked, setOpen] = useState<string | null | undefined>(undefined); // undefined: the first table is open
  const [hover, setHover] = useState<string | null>(null);
  const [code, setCode] = useState('');
  useEffect(() => { if (file) fetch(`/api/source/${folder}/${file}`).then(r => r.text()).then(setCode); }, [folder, file]);
  if (error) return <div className="pane"><div className="pane-head"><span>Database</span></div><p className="muted pad">Postgres isn't answering ({error}). Start it on the Setup page.</p></div>;
  if (!data) return <div className="pane"><div className="pane-head"><span>Database</span></div><p className="muted pad">Reading Postgres…</p></div>;
  const old = new Map(before?.tables.map(t => [t.name, t]));
  // Only what this step works on: tables its code names, and tables the run changed.
  const changed = (t: Table) => { const o = old.get(t.name); return before && (!o || o.rows !== t.rows || o.columns.length !== t.columns.length || o.indexes.length !== t.indexes.length); };
  const tables = only ? only.map(name => data.tables.find(t => t.name === name)).filter((t): t is Table => !!t) : data.tables.filter(t => new RegExp(`\\b${t.name}\\b`).test(code) || changed(t));
  if (!tables.length && !live) return null;
  const open = picked === undefined ? tables[0]?.name ?? null : picked;
  return (
    <div className="pane">
      <div className="pane-head">
        <span>Database {live && <span className="live">live</span>}</span>
        <span className="muted">Postgres · {only ? 'live, as it is now' : 'the tables this step uses'}</span>
      </div>
      {!tables.length ? <p className="muted pad">No changes yet.</p> : (
        <div className="dbgrid">
          {tables.map(t => {
            const was = old.get(t.name), isNew = before && !was, delta = was ? t.rows - was.rows : 0;
            const linked = hover && (hover === t.name || t.columns.some(c => c.ref === hover) || data.tables.find(x => x.name === hover)?.columns.some(c => c.ref === t.name));
            return (
              <button key={t.name} className={`dbtable ${open === t.name ? 'on' : ''} ${hover && !linked ? 'faint' : ''}`}
                onClick={() => setOpen(open === t.name ? null : t.name)} onMouseEnter={() => setHover(t.name)} onMouseLeave={() => setHover(null)}>
                <div className="dbt-head">
                  <b>{t.name}</b>{isNew && <span className="tag">new</span>}{t.rls && <span className="tag" title="Row-Level Security: Postgres filters rows by who is asking"><Lock />RLS</span>}
                  <span className="dbt-rows">{n(t.rows)} rows{delta ? <b> {delta > 0 ? '+' : ''}{n(delta)}</b> : null}</span>
                </div>
                {t.columns.map(c => {
                  const newCol = was && !was.columns.some(x => x.name === c.name);
                  return (
                    <div key={c.name} className={`dbcol ${newCol ? 'new' : ''}`}>
                      <span className="dbk">{c.key === 'pk' ? <Key /> : c.key === 'fk' ? <Link2 /> : null}</span>
                      <span>{c.name}</span>
                      <span className="muted" title={c.type}>{c.key === 'fk' ? `→ ${c.ref}` : plainType(c.type)}</span>
                      {newCol && <span className="tag">new</span>}
                    </div>
                  );
                })}
                {t.indexes.map(i => {
                  const newIdx = was && !was.indexes.some(x => x.name === i.name);
                  return <div key={i.name} className="dbidx" title={i.name}><Zap className="inline" />{i.kind}{newIdx && <span className="tag">new</span>}</div>;
                })}
              </button>
            );
          })}
        </div>
      )}
      {open && <Rows table={open} m={m} live={live} />}
      <p className="pad muted" style={{ paddingTop: 0 }}><Key className="inline" /> the row's id · <Link2 className="inline" /> points to a row in another table · <Zap className="inline" /> an index: makes a search fast. Click a table to see its rows.</p>
    </div>
  );
}

type Cell = string | null | { vector: number[] } | { list: string[] };

/** The newest rows of a table, as they are stored: text as text, a vector as its numbers. */
function Rows({ table, m, live }: { table: string; m: string; live: boolean }) {
  const { data, error } = usePoll<{ columns: string[]; rows: Cell[][] }>(`/api/db/${table}?m=${m}`, live, 1500);
  if (error) return <p className="muted pad">{error}</p>;
  if (!data) return <p className="muted pad">Reading {table}…</p>;
  return (
    <div className="dbrows">
      <div className="lbl">How {table} is stored · the newest {data.rows.length} rows</div>
      {data.rows.length ? (
        <div style={{ overflowX: 'auto' }}><table>
          <thead><tr>{data.columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{data.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}><Value v={v} /></td>)}</tr>)}</tbody>
        </table></div>
      ) : <p className="muted">Empty.</p>}
    </div>
  );
}

function Value({ v }: { v: Cell }) {
  if (v === null) return <span className="muted">–</span>;
  if (typeof v === 'string') return v.length > 30 ? <span className="cell-text">{v}</span> : <span style={{ whiteSpace: 'nowrap' }}>{v}</span>;
  if ('list' in v) return v.list.length ? <>{v.list.map(x => <span key={x} className="tag">{x}</span>)}</> : <span className="muted">empty</span>;
  return <VectorStrip values={v.vector} />;
}

/** A vector drawn as it is: one bar per number, up for positive, down for negative. */
// ---------- The queues: jobs waiting, running, retrying, done, failed ----------
export function QueueView({ live, before }: { live: boolean; before?: QueueSnap }) {
  const { data, error } = usePoll<QueueSnap>('/api/queues', live, 400);
  const [all, setAll] = useState(false);
  // Every queue this run touched at any moment (a script may empty its queue first, so the final counts can match the old ones).
  const touched = useRef(new Set<string>());
  useEffect(() => { touched.current.clear(); }, [before]);
  if (error) return <div className="pane"><div className="pane-head"><span>Queues</span></div><p className="muted pad">Redis isn't answering ({error}). Start it on the Setup page.</p></div>;
  if (!data) return <div className="pane"><div className="pane-head"><span>Queues</span></div><p className="muted pad">Reading Redis…</p></div>;
  const old = new Map(before?.map(q => [q.name, q]));
  const changed = (q: Queue) => { const o = old.get(q.name); return !o || o.done !== q.done || o.failed !== q.failed || q.waiting + q.active + q.retrying > 0; };
  for (const q of data) if (changed(q)) touched.current.add(q.name);
  const busy = before ? data.filter(q => touched.current.has(q.name)) : data;
  const shown = all || !before ? data : busy;
  const Dots = ({ count, kind }: { count: number; kind: string }) => (
    <span className="qdots">{Array.from({ length: Math.min(count, 40) }, (_, i) => <i key={i} className={kind} />)}{count > 40 && <span className="muted"> +{count - 40}</span>}</span>
  );
  return (
    <div className="pane">
      <div className="pane-head"><span>Queues {live && <span className="live">live</span>}</span><span className="muted">Redis · BullMQ · {data.length} queues</span></div>
      {!shown.length ? <p className="muted pad">{before ? 'This run hasn’t touched a queue yet.' : 'No queues yet.'}</p> : (
        <div className="qlist">
          <div className="qrow head"><span>queue</span><span>waiting</span><span>running</span><span>retrying</span><span>done</span><span>failed</span></div>
          {shown.map(q => {
            const o = old.get(q.name);
            const d = (now: number, was?: number) => (o && now - (was ?? 0) > 0 ? <b> +{n(now - (was ?? 0))}</b> : null);
            return (
              <div key={q.name} className="qrow">
                <span className="mono">{q.name}</span>
                <span><Dots count={q.waiting} kind="wait" /></span>
                <span><Dots count={q.active} kind="run" /></span>
                <span><Dots count={q.retrying} kind="retry" /></span>
                <span className="mono">{n(q.done)}{d(q.done, o?.done)}</span>
                <span className="mono">{n(q.failed)}{d(q.failed, o?.failed)}</span>
              </div>
            );
          })}
        </div>
      )}
      {before && data.length > busy.length && <button className="btn ghost xs muted" style={{ margin: '0 12px 10px' }} onClick={() => setAll(!all)}>{all ? 'Only queues this run used' : `Show all ${data.length} queues`}</button>}
    </div>
  );
}
