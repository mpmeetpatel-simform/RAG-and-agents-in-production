// Setup: start and stop what the course runs on, sign in to ChatGPT, and look inside each one, live.
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, LoaderCircle, LogOut, Play, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { VectorStrip } from './viz/kit.tsx';

type Service = { id: string; name: string; what: string; group: string; ok: boolean; button: boolean; builtIn?: boolean; note?: string };
type Account = { name: string; signedIn: boolean; email?: string };
type Cell = string | null | { vector: number[] } | { list: string[] };
type Table = { title: string; columns: string[]; rows: Cell[][]; page?: { offset: number; size: number; total: number } };
type Live = { facts: [string, string][]; tables: Table[]; pick?: { label: string; options: string[]; value: string }; link?: { label: string; url: string }; tryText?: string };

const SECTIONS = ['Databases', 'Job queue', 'Embedding models', 'Language models', 'Web search', 'Parsing', 'API'];

export function Setup() {
  const [services, setServices] = useState<Service[] | null>(null);
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [busy, setBusy] = useState<Record<string, { action: 'start' | 'stop'; since: number }>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);

  const load = () => {
    fetch('/api/services').then(r => r.json()).then(setServices);
    fetch('/api/chatgpt').then(r => r.json()).then(a => setAccounts(Array.isArray(a) ? a : []));
  };
  useEffect(load, []);

  // While something is starting or stopping, check every 2 s until it's done (model servers take a few seconds to load).
  useEffect(() => {
    if (!Object.keys(busy).length) return;
    const t = setTimeout(() => fetch('/api/services').then(r => r.json()).then((list: Service[]) => {
      setServices(list);
      const next = { ...busy };
      for (const [id, b] of Object.entries(busy)) {
        const s = list.find(x => x.id === id)!;
        if ((b.action === 'start') === s.ok) delete next[id];
        else if (Date.now() - b.since > 90_000) {
          delete next[id];
          setErrors(e => ({ ...e, [id]: b.action === 'start' ? `Still not up after 90 s.${['embedder', 'nextWord', 'reranker'].includes(id) ? ` See data/.logs/${id}.log` : ''}` : 'Still running.' }));
        }
      }
      setBusy(next);
    }), 2000);
    return () => clearTimeout(t);
  }, [busy]);

  async function control(s: Service, action: 'start' | 'stop') {
    setErrors(e => ({ ...e, [s.id]: '' }));
    setBusy(b => ({ ...b, [s.id]: { action, since: Date.now() } }));
    const res = await fetch(`/api/services/${s.id}`, { method: 'POST', body: JSON.stringify({ action }) });
    if (!res.ok) {
      const { error } = await res.json();
      setErrors(e => ({ ...e, [s.id]: error }));
      setBusy(b => { const { [s.id]: _, ...rest } = b; return rest; });
    }
  }

  if (!services) return null;
  const startable = services.filter(s => s.button && !s.ok && !busy[s.id]);
  const stoppable = services.filter(s => s.button && s.ok && !busy[s.id]);

  return (
    <div className="scroll"><div className="col results">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <h1 style={{ marginRight: 'auto' }}>Setup</h1>
        {startable.length > 1 && <button className="btn outline sm" onClick={() => startable.forEach(s => control(s, 'start'))}><Play />Start all</button>}
        {stoppable.length > 1 && <button className="btn ghost sm muted" onClick={() => stoppable.forEach(s => control(s, 'stop'))}><Square />Stop all</button>}
      </div>
      {SECTIONS.map(group => {
        const list = services.filter(s => s.group === group);
        if (!list.length) return null;
        return <div key={group}>
          <div className="plabel" style={{ marginTop: 20 }}>{group}</div>
          <div className="frame" style={{ margin: 0 }}>
            {list.map(s => {
              const b = busy[s.id], isOpen = open === s.id, canOpen = s.ok || s.id === 'chat' || s.id === 'search';
              return <div key={s.id} className="svc">
                <div className="svc-row">
                  <span className={`dot ${s.ok ? '' : 'warn'}`} title={s.ok ? 'running' : 'not running'} />
                  <button className="svc-name" disabled={!canOpen} onClick={() => setOpen(isOpen ? null : s.id)} title={canOpen ? 'Look inside' : 'Start it to look inside'}>
                    {canOpen ? (isOpen ? <ChevronDown /> : <ChevronRight />) : <span style={{ width: 14 }} />}<b>{s.name}</b><span className="muted">{s.what}</span>
                  </button>
                  {s.builtIn ? <span className="mono muted" style={{ fontSize: 12 }}>{s.note}</span>
                    : s.id === 'chat' ? <span className="mono muted" style={{ fontSize: 12 }}>{s.ok ? 'signed in' : 'sign in inside'}</span>
                    : s.id === 'search' ? <span className="mono muted" style={{ fontSize: 12 }}>{s.ok ? 'key saved' : 'paste a key inside'}</span>
                    : b ? <button className="btn ghost sm" disabled><LoaderCircle className="spin" />{b.action === 'start' ? 'Starting' : 'Stopping'}</button>
                    : s.ok ? <button className="btn ghost sm muted" onClick={() => control(s, 'stop')}><Square />Stop</button>
                    : <button className="btn default sm" onClick={() => control(s, 'start')}><Play />Start</button>}
                </div>
                {errors[s.id] && <div className="err" style={{ whiteSpace: 'pre-wrap', fontSize: 12, padding: '0 14px 10px 40px' }}>{errors[s.id]}</div>}
                {isOpen && s.id === 'chat' && <div className="inside"><Accounts accounts={accounts} onChange={load} /></div>}
                {isOpen && s.id === 'search' && <div className="inside"><SearchKey saved={s.ok} onChange={load} /></div>}
                {isOpen && s.ok && s.id !== 'search' && <LiveView id={s.id} />}
              </div>;
            })}
          </div>
        </div>;
      })}
    </div></div>
  );
}

/** What one service holds right now. Asks again every 2 seconds while it's open. */
function LiveView({ id }: { id: string }) {
  const [data, setData] = useState<Live | { error: string } | null>(null);
  const [pick, setPick] = useState('');
  const [offset, setOffset] = useState(0);
  const [text, setText] = useState('');
  const [tried, setTried] = useState('');
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const q = new URLSearchParams({ ...(pick && { pick }), ...(tried && { text: tried }), ...(offset && { offset: String(offset) }) });
      const d = await fetch(`/api/live/${id}?${q}`).then(r => r.json(), e => ({ error: String(e) }));
      if (!stop) setData(d);
    };
    tick();
    const t = setInterval(tick, 2000);
    return () => { stop = true; clearInterval(t); };
  }, [id, pick, tried, offset]);
  if (!data) return <div className="inside muted"><LoaderCircle className="spin" /></div>;
  if ('error' in data) return <div className="inside err">{data.error}</div>;
  return <div className="inside">
    <div className="live-facts mono">{data.facts.map(([k, v]) => <div key={k}><span className="muted">{k}</span><span>{v}</span></div>)}</div>
    {(data.pick || data.link) && <div className="live-bar">
      {data.pick && <label className="mono muted">{data.pick.label} <select value={data.pick.value} onChange={e => { setPick(e.target.value); setOffset(0); }}>{data.pick.options.map(o => <option key={o}>{o}</option>)}</select></label>}
      {data.link && <a className="btn ghost xs" href={data.link.url} target="_blank" rel="noreferrer"><ExternalLink />{data.link.label}</a>}
    </div>}
    {data.tryText !== undefined && <div className="args" style={{ margin: 0 }}>
      <span className="mono muted">try</span>
      <input value={text} placeholder={data.tryText} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && setTried(text.trim() || data.tryText!)} />
      <button className="btn outline sm" onClick={() => setTried(text.trim() || data.tryText!)}>Embed</button>
    </div>}
    {data.tables.map(t => <LiveTable key={t.title} t={t} onPage={setOffset} />)}
  </div>;
}

/** One table. Long text and vectors are shortened; click a row to see all of it, every number of the vector included. */
function LiveTable({ t, onPage }: { t: Table; onPage: (offset: number) => void }) {
  const [opened, setOpened] = useState<string | null>(null);
  const key = (r: Cell[]) => JSON.stringify(r[0]);
  const deep = t.rows.some(r => r.some(c => c !== null && (typeof c === 'object' || c.length > 80)));
  const p = t.page;
  return <div>
    <div className="lbl" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      <span>{t.title}{p ? ` · ${p.total ? `${(p.offset + 1).toLocaleString('en')}–${Math.min(p.total, p.offset + t.rows.length).toLocaleString('en')} of ${p.total.toLocaleString('en')}` : 'empty'}` : ''}</span>
      {p && p.total > p.size && <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
        <button className="btn ghost xs" disabled={p.offset === 0} onClick={() => onPage(Math.max(0, p.offset - p.size))}><ChevronLeft />Prev</button>
        <button className="btn ghost xs" disabled={p.offset + p.size >= p.total} onClick={() => onPage(p.offset + p.size)}>Next<ChevronRight /></button>
      </span>}
    </div>
    {t.rows.length === 0 ? <div className="muted">empty</div> : <div className="live-table"><table>
      <thead><tr>{t.columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{t.rows.map(r => {
        const k = key(r), on = opened === k;
        return [
          <tr key={k} className={deep ? 'click' : ''} onClick={() => deep && setOpened(on ? null : k)}>{r.map((c, j) => <td key={j}>{cell(c)}</td>)}</tr>,
          on && <tr key={k + ':open'} className="open"><td colSpan={t.columns.length}>{r.map((c, j) => <div key={j} className="full">
            <span className="mono muted">{t.columns[j]}{c !== null && typeof c === 'object' && 'vector' in c ? ` · ${c.vector.length.toLocaleString('en')} numbers` : ''}</span>
            {c !== null && typeof c === 'object' && 'vector' in c
              ? <><VectorStrip values={c.vector} /><div className="numbers mono">[{c.vector.map(x => Math.round(x * 10000) / 10000).join(', ')}]</div></>
              : <div style={{ whiteSpace: 'pre-wrap' }}>{c === null ? 'null' : typeof c === 'string' ? c : c.list.join(', ')}</div>}
          </div>)}</td></tr>,
        ];
      })}</tbody>
    </table></div>}
  </div>;
}

const cell = (c: Cell) => c === null ? <span className="muted">null</span>
  : typeof c === 'string' ? <span className="clamp">{c}</span>
  : 'vector' in c ? <div className="vec-cell"><VectorStrip values={c.vector} /></div>
  : c.list.join(', ');

function Accounts({ accounts, onChange }: { accounts: Account[] | null; onChange: () => void }) {
  const [name, setName] = useState('');
  const [pending, setPending] = useState<{ id: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const fresh = accounts?.length ? '' : 'default';

  // Poll the sign-in until ChatGPT sends you back.
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(async () => {
      const s = await (await fetch(`/api/chatgpt/signin/${pending.id}`)).json();
      if (s.state === 'pending') return;
      setPending(null);
      if (s.state !== 'complete') setError(s.error ?? `Sign-in ${s.state}.`);
      else setName('');
      onChange();
    }, 1500);
    return () => clearInterval(t);
  }, [pending]);

  async function signIn() {
    setError('');
    const tab = window.open('about:blank', '_blank'); // open now, so the browser doesn't block it as a popup
    const res = await fetch('/api/chatgpt/signin', { method: 'POST', body: JSON.stringify({ name: name.trim() || fresh || 'default' }) });
    const data = await res.json();
    if (!res.ok) { tab?.close(); return setError(data.error); }
    if (tab) tab.location.href = data.url;
    setPending(data);
  }
  async function signOut(n: string) {
    await fetch('/api/chatgpt/signout', { method: 'POST', body: JSON.stringify({ name: n }) });
    onChange();
  }

  return (
    <>
      {accounts && accounts.length > 0 && <div className="plist" style={{ marginBottom: 10 }}>
        {accounts.map(a => (
          <div key={a.name} style={{ alignItems: 'center' }}>
            <span><span className={`dot ${a.signedIn ? '' : 'warn'}`} style={{ marginRight: 8 }} /><b>{a.name}</b>
              <span className="muted" style={{ marginLeft: 8 }}>{a.signedIn ? a.email ?? '' : 'signed out: sign in again below'}</span></span>
            {a.signedIn && <button className="btn ghost xs muted" onClick={() => signOut(a.name)}><LogOut />Sign out</button>}
          </div>
        ))}
      </div>}
      <div className="args" style={{ marginTop: 0 }}>
        <span className="mono muted">name</span>
        <input value={name} placeholder={fresh || 'e.g. work'} disabled={!!pending} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && !pending && signIn()} />
        {pending
          ? <button className="btn ghost sm" disabled><LoaderCircle className="spin" />Waiting for ChatGPT</button>
          : <button className="btn default sm" onClick={signIn}>{accounts?.length ? 'Add account' : 'Sign in with ChatGPT'}</button>}
      </div>
      {pending && <p className="muted" style={{ fontSize: 12 }}>Finish signing in on the ChatGPT tab. If no tab opened, <a href={pending.url} target="_blank" rel="noreferrer">open it here</a>.</p>}
      {error && <p className="err" style={{ fontSize: 12 }}>{error}</p>}
    </>
  );
}

/** TinyFish's key: pasted once, saved into .env as TINYFISH_API_KEY. Free keys at agent.tinyfish.ai/api-keys. */
function SearchKey({ saved, onChange }: { saved: boolean; onChange: () => void }) {
  const [key, setKey] = useState('');
  const [note, setNote] = useState('');
  async function save() {
    const res = await fetch('/api/ch6/key', { method: 'POST', body: JSON.stringify({ key }) });
    const d = await res.json();
    setNote(res.ok ? 'Saved in .env.' : d.error);
    if (res.ok) { setKey(''); onChange(); }
  }
  return (
    <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
      <span className="muted">{saved ? 'A key is saved. Paste another to replace it.' : 'Chapter 6’s web agent searches the web with TinyFish. The free plan allows 30 searches a minute.'}{' '}
        <a href="https://agent.tinyfish.ai/api-keys" target="_blank" rel="noreferrer">Get a key <ExternalLink size={11} /></a></span>
      <form style={{ display: 'flex', gap: 6 }} onSubmit={e => { e.preventDefault(); save(); }}>
        <input className="input" type="password" placeholder="TinyFish API key" value={key} onChange={e => setKey(e.target.value)} style={{ flex: 1 }} autoComplete="off" />
        <button className="btn default sm" type="submit" disabled={!key.trim()}>Save</button>
      </form>
      {note && <span className="muted">{note}</span>}
    </div>
  );
}
