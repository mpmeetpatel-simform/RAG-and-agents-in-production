// Setup: start and stop what the course runs on, and sign in to ChatGPT. Only what you've reached is shown.
import { LoaderCircle, LogOut, Play, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { pad } from './features.ts';

type Service = { id: string; name: string; what: string; from: number; ok: boolean; button: boolean };
type Account = { name: string; signedIn: boolean; email?: string };

export function Setup({ level, teacher }: { level: number; teacher: boolean }) {
  const [services, setServices] = useState<Service[] | null>(null);
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [busy, setBusy] = useState<Record<string, { action: 'start' | 'stop'; since: number }>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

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
          setErrors(e => ({ ...e, [id]: b.action === 'start' ? `Still not up after 90 s.${['embedder', 'embedderSmall', 'reranker'].includes(id) ? ` See data/.logs/${id}.log` : ''}` : 'Still running.' }));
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
  const shown = services.filter(s => teacher || s.from <= level);
  const later = services.length - shown.length;
  const startable = shown.filter(s => s.button && !s.ok && !busy[s.id]);
  const stoppable = shown.filter(s => s.button && s.ok && !busy[s.id]);

  return (
    <div className="scroll"><div className="col results">
      <h1>Setup</h1>
      <p className="muted" style={{ margin: 0 }}>What the course runs on. Everything stays on your computer except the ChatGPT answers.</p>

      <div className="plabel" style={{ marginTop: 24 }}>Services</div>
      <div className="frame" style={{ margin: 0 }}><table>
        <tbody>{shown.filter(s => s.button).map(s => {
          const b = busy[s.id];
          return (
            <tr key={s.id}>
              <td style={{ width: 16 }}><span className={`dot ${s.ok ? '' : 'warn'}`} title={s.ok ? 'running' : 'not running'} /></td>
              <td><b>{s.name}</b><div className="muted" style={{ fontSize: 12 }}>{s.what}</div>
                {errors[s.id] && <div className="err" style={{ whiteSpace: 'pre-wrap', fontSize: 12, marginTop: 4 }}>{errors[s.id]}</div>}</td>
              <td className="mono muted" style={{ fontSize: 12 }}>from {pad(s.from)}</td>
              <td style={{ textAlign: 'right', width: 110 }}>
                {b ? <button className="btn ghost sm" disabled><LoaderCircle className="spin" />{b.action === 'start' ? 'Starting' : 'Stopping'}</button>
                  : s.ok ? <button className="btn ghost sm muted" onClick={() => control(s, 'stop')}><Square />Stop</button>
                  : <button className="btn default sm" onClick={() => control(s, 'start')}><Play />Start</button>}
              </td>
            </tr>
          );
        })}</tbody>
      </table></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
        {startable.length > 1 && <button className="btn outline sm" onClick={() => startable.forEach(s => control(s, 'start'))}><Play />Start all</button>}
        {!startable.length && stoppable.length > 1 && <button className="btn ghost sm muted" onClick={() => stoppable.forEach(s => control(s, 'stop'))}><Square />Stop all</button>}
        {later > 0 && <span className="muted" style={{ fontSize: 12 }}>{later} more {later === 1 ? 'service appears' : 'services appear'} when a module needs {later === 1 ? 'it' : 'them'}.</span>}
      </div>

      <div className="plabel" style={{ marginTop: 28 }}>ChatGPT accounts</div>
      <p className="muted" style={{ margin: '0 0 10px', fontSize: 13 }}>
        A free account works. With more than one, questions take turns, and when one account hits its limit the next one answers.
      </p>
      <Accounts accounts={accounts} onChange={load} />
    </div></div>
  );
}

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
