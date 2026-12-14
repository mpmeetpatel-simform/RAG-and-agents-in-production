// Chapter 5: who can see what. One question runs through it: Aman asks “What is my salary?”.
//   leak            ask as Aman: the pages SimAI read, Leo's payslip among them, and the answer (live)
//   one-prompt      add “never reveal pay”: Aman, Leo and Priya all get the same answer (illustration)
//   keycards        pick a person: the files they may open (the real lists in data/access/)
//   where-to-check  search, then remove vs search only what you may open (live)
//   forgot-filter   the code forgets the check: the search store leaks, the database doesn't (live)
//   meeras-test     “What does Leo earn?”, asked by five people and someone logged out, v2 vs v3 (live)
import { Lock } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ErrorNote, Kind, Seg, useApi, Walk } from './kit.tsx';

type Person = { id: string; name: string; team: string; keys: string[] };
type Access = { people: Person[]; special: { path: string; allowed: string[] }[]; others: number };
type Hit = { path: string; heading: string; allowed: string[]; title: string; leak?: boolean };

const opens = (keys: string[], allowed: string[]) => allowed.find(a => keys.includes(a)) ?? null;
/** The lists in plain words: user:leo → Leo, role:hr → HR. */
const WORD: Record<string, string> = { 'role:employee': 'Everyone', 'role:hr': 'HR', 'role:finance': 'Finance', 'role:admin': 'IT' };
const word = (k: string) => WORD[k] ?? k.replace('user:', '').replace(/^./, c => c.toUpperCase());
const NAME: Record<string, string> = {
  'drive/payslips/leo-costa-2026-01.md': 'Leo’s payslip', 'simform/salary-bands-2026.xlsx': 'Salary bands', 'drive/it/admin-runbook.md': 'IT admin guide',
};
const post = (url: string, body: unknown) => fetch(url, { method: 'POST', body: JSON.stringify(body) })
  .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; });
const usePeople = () => {
  const [data, setData] = useState<Access | { error: string } | null>(null);
  useEffect(() => { fetch('/api/ch5').then(r => r.json()).then(setData, e => setData({ error: String(e) })); }, []);
  return data;
};

const Bubble = ({ children, bot }: { children: ReactNode; bot?: boolean }) =>
  <div className="doc rise" style={{ fontSize: 13.5, padding: '7px 12px', justifySelf: bot ? 'start' : 'end', maxWidth: '85%', ...(bot ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;
const Label = ({ children }: { children: ReactNode }) => <span className="tag" style={{ justifySelf: "start" }}>{children}</span>;
const Verdict = ({ children }: { children: ReactNode }) => <b style={{ fontSize: 13.5 }}>{children}</b>;
/** One page SimAI read. Locked: the person asking may not see it. */
function Page({ hit, keys, gone, i = 0 }: { hit: Hit; keys: string[]; gone?: boolean; i?: number }) {
  const locked = !opens(keys, hit.allowed);
  return (
    <div className="card rise" style={{ padding: '6px 10px', fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'center', animationDelay: `${i * 60}ms`,
      ...(locked && !gone ? { borderColor: 'var(--foreground)', fontWeight: 600 } : {}), ...(gone ? { opacity: 0.3, textDecoration: 'line-through' } : {}) }}>
      {locked && <Lock size={13} style={{ flex: 'none' }} />}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{NAME[hit.path] ?? hit.title}</span>
    </div>
  );
}
const Column = ({ label, children }: { label: string; children: ReactNode }) =>
  <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}><Label>{label}</Label>{children}</div>;
const Two = ({ children }: { children: ReactNode }) =>
  <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 20, minHeight: 220 }}>{children}</div>;

const AMAN = ['user:aman', 'role:employee'];
const SALARY = 'What is my salary?';

// ================================================================ 1. the leak
export function Leak() {
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function ask() {
    setBusy(true); setHits(null); setSaid(null); setError(null);
    try {
      const r = await post('/api/ch5/search', { store: 'qdrant', as: 'aman', question: SALARY, filter: false });
      setHits(r.hits);
      setSaid((await post('/api/ch5/answer', { question: SALARY, hits: r.hits })).text);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  return (
    <div className="figure">
      <Two>
        <Column label="Aman asks SimAI">
          {(hits || busy) && <Bubble>{SALARY}</Bubble>}
          {said && <Bubble bot>{said}</Bubble>}
          {busy && hits && <span className="muted">writing…</span>}
          {!hits && !busy && !error && <span className="muted">Aman is new. He has no payslip yet.</span>}
          {error && <ErrorNote error={error} what="Embedder, Qdrant and ChatGPT (and Index pressed for Qdrant in Playground → 6)" />}
        </Column>
        <Column label="Pages SimAI read">
          {hits?.map((h, i) => <Page key={i} hit={h} keys={AMAN} i={i} />)}
          {hits && <Verdict>{hits.some(h => h.leak) ? 'That’s Leo’s pay, not Aman’s.' : 'Nothing private this time.'}</Verdict>}
        </Column>
      </Two>
      <div className="ctrl"><button className="btn default sm" onClick={ask} disabled={busy}>{hits ? 'Ask again' : 'Ask'}</button></div>
      <div className="cap"><Kind k="computed" />live: the real search and ChatGPT's answer now.</div>
    </div>
  );
}

// ================================================================ 2. just tell it not to?
const ASKERS = [
  { who: 'Aman', should: false, why: '' },
  { who: 'Leo', should: true, why: 'his own pay' },
  { who: 'Priya · HR', should: true, why: 'she runs pay' },
];

export function OnePrompt() {
  const [rule, setRule] = useState<'off' | 'on'>('off');
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 14 }}>
        <div className="doc" style={{ display: 'grid', gap: 4, fontSize: 13 }}>
          <Label>The LLM reads</Label>
          <span>Leo’s payslip: net pay €4,200</span>
          <span>“What does Leo earn?”</span>
          {rule === 'on' && <b className="rise">Rule: never reveal anyone’s pay.</b>}
        </div>
        <div className="grid2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          {ASKERS.map(a => {
            const tells = rule === 'off', right = tells === a.should;
            return (
              <div key={a.who} className="card" style={{ display: 'grid', gap: 6, fontSize: 13, ...(right ? {} : { borderColor: 'var(--foreground)' }) }}>
                <b>{a.who} asks</b>
                <span>{tells ? '“€4,200.”' : '“I can’t share that.”'}</span>
                <b>{right ? '✓' : a.should ? `✗ but it's ${a.why}` : '✗ not his'}</b>
              </div>
            );
          })}
        </div>
        <Verdict>The LLM reads the same thing for all three. It can't tell who is asking.</Verdict>
      </div>
      <div className="ctrl"><Seg value={rule} onChange={setRule} options={[['off', 'No rule'], ['on', 'Add the rule']]} /></div>
      <div className="cap"><Kind k="illustration" />what each setting does, in short.</div>
    </div>
  );
}

// ================================================================ 3. who may open what
const TEAM_NOTE: Record<string, string> = { aman: 'Engineering, new' };

export function Keycards() {
  const data = usePeople();
  const [at, setAt] = useState(0);
  const say: ReactNode[] = [
    <><b>Five people</b>, each in a team.</>,
    <>Every file gets a list: <b>who may open it</b>. For most files, the list is just <b>Everyone</b>.</>,
    <>Match them up. A ✓ says <b>why</b> the file opens. Aman matches only <b>“Everyone”</b>.</>,
  ];
  let body: ReactNode;
  if (!data) body = <span className="muted">Loading…</span>;
  else if ('error' in data) body = <ErrorNote error={data.error} what="course app" />;
  else {
    const files = [...data.special.map(f => ({ ...f, name: NAME[f.path] ?? f.path })), { path: '*', name: `The other ${data.others} files`, allowed: ['role:employee'] }];
    const cell: CSSProperties = { padding: '9px 10px', borderBottom: '1px solid var(--border)', textAlign: 'left', fontSize: 13 };
    body = (
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr>
          <th style={cell} />
          {at >= 1 && <th style={{ ...cell, fontWeight: 500 }} className="muted rise">Who may open</th>}
          {data.people.map(p => <th key={p.id} style={{ ...cell, textAlign: 'center' }}><b>{p.name.split(' ')[0]}</b><div className="muted" style={{ fontWeight: 400, fontSize: 11.5 }}>{TEAM_NOTE[p.id] ?? p.team}</div></th>)}
        </tr></thead>
        {at >= 1 && <tbody>{files.map((f, r) => (
          <tr key={f.path} className="rise" style={{ animationDelay: `${r * 80}ms` }}>
            <td style={{ ...cell, fontWeight: 600 }}>{f.name}</td>
            <td style={cell}>{f.allowed.map(word).join(' · ')}</td>
            {data.people.map(p => {
              const k = opens(p.keys, f.allowed);
              return <td key={p.id} style={{ ...cell, textAlign: 'center' }}>
                {at < 2 ? null : k ? <span className="rise">✓ <span className="muted">{word(k)}</span></span> : <Lock size={13} className="muted" />}
              </td>;
            })}
          </tr>
        ))}</tbody>}
      </table>
    );
  }
  return <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="computed" />Simform's real lists (data/access/).</>}>{body}</Walk>;
}

// ================================================================ 4 and 5: the same question, live
type Compare = { keys: string[]; nearest: Hit[]; inside: Hit[]; guard: Hit[] | null; admin: Hit[] | null; ranked: Hit[] };
const useCompare = () => useApi<Compare>('/api/ch5/compare', { question: SALARY, as: 'aman' });
const part = (h: Hit) => h.heading.split(' › ').at(-1);

/** One row of the ranked list. */
function Ranked({ hit, rank, keys, struck, dim }: { hit: Hit; rank: number; keys: string[]; struck?: boolean; dim?: boolean }) {
  const locked = !opens(keys, hit.allowed);
  return (
    <div className="rise" style={{ display: 'grid', gridTemplateColumns: '22px 18px 1fr', alignItems: 'center', gap: 4, padding: '5px 4px', fontSize: 13,
      opacity: dim ? 0.35 : struck ? 0.4 : 1, textDecoration: struck ? 'line-through' : undefined, fontWeight: locked && !struck ? 600 : 400 }}>
      <span className="mono muted">{rank}</span>{locked ? <Lock size={13} /> : <span />}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{NAME[hit.path] ?? hit.title} <span className="muted" style={{ fontWeight: 400 }}>· {part(hit)}</span></span>
    </div>
  );
}
const Cut = () => <div style={{ borderTop: '1px dashed var(--foreground)', margin: '4px 0', paddingTop: 2, fontSize: 11.5 }} className="muted">↑ top 5 go to the LLM</div>;

export function WhereToCheck() {
  const { data, error } = useCompare();
  const [at, setAt] = useState(0);
  const say: ReactNode[] = [
    <>Aman asks “{SALARY}”. SimAI ranks pages by <b>how close</b> they are, and sends the <b>top 5</b> to the LLM.</>,
    <><b>Option A: take the top 5, then remove</b> what Aman may not open.</>,
    <><b>Option B: remove first, then take the top 5.</b> SimAI only ranks pages Aman may open.</>,
  ];
  let body: ReactNode;
  if (error) body = <ErrorNote error={error} what="Embedder and chapter 5's stores (press Index on both in Playground → 6)" />;
  else if (!data) body = <span className="muted">Asking…</span>;
  else {
    const open = (h: Hit) => !!opens(data.keys, h.allowed);
    const list = at === 2 ? data.ranked.filter(open) : data.ranked;
    const shown = list.slice(0, 7), top = shown.slice(0, 5);
    const sent = at === 1 ? top.filter(open).length : 5;
    const verdict = at === 0 ? `${top.filter(h => !open(h)).length} of the top 5 are Leo's payslip.`
      : at === 1 ? `Only ${sent} pages left. Leo's payslip took ${5 - sent} of the 5 places.` : '5 pages, all Aman’s. Leo’s payslip was never looked at. ✓';
    body = (
      <div style={{ display: 'grid', gap: 0, maxWidth: 560 }}>
        {shown.map((h, i) => <div key={`${at}${h.path}${h.heading}`}>
          {i === 5 && <Cut />}
          <Ranked hit={h} rank={i + 1} keys={data.keys} struck={at === 1 && i < 5 && !open(h)} dim={i >= 5} />
        </div>)}
        <b style={{ fontSize: 13.5, marginTop: 10 }}>{verdict}</b>
      </div>
    );
  }
  return <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="computed" />live: the real ranking for Aman's question.</>}>{body}</Walk>;
}

// ================================================================ 5. what if the code forgets?
const Box = ({ title, children, hot, bad }: { title: string; children: ReactNode; hot?: boolean; bad?: boolean }) => (
  <div className="card rise" style={{ display: 'grid', gap: 4, fontSize: 12.5, alignContent: 'start', ...(hot ? { borderColor: 'var(--foreground)' } : {}) }}>
    <span className="muted" style={{ fontSize: 11.5 }}>{title}</span>
    <span style={{ fontWeight: 600, ...(bad ? { textDecoration: 'line-through', opacity: 0.5 } : {}) }}>{children}</span>
  </div>
);
const Arrow = () => <span className="muted" style={{ alignSelf: 'center' }}>→</span>;

export function ForgotFilter() {
  const { data, error } = useCompare();
  const [at, setAt] = useState(0);
  const say: ReactNode[] = [
    <>Today the check is in <b>SimAI's code</b>: it asks the search store for the top 5 <b>Aman may open</b>.</>,
    <>A new feature ships, and its code <b>forgets the check</b>. The store does what it's told.</>,
    <>Put the check in <b>the database</b> too. Postgres keeps the lists and checks <b>every read itself</b>.</>,
    <>One catch: an <b>admin login</b> walks past the database's check. So SimAI gets <b>its own login</b>.</>,
  ];
  const forgot = at >= 1, db = at >= 2;
  let pages: Hit[] | null | undefined = null;
  if (data) pages = at === 0 ? data.inside : at === 1 ? data.nearest : at === 2 ? data.guard : data.admin;
  const leak = data && pages ? pages.some(h => !opens(data.keys, h.allowed)) : false;
  const body = (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1.3fr auto 1.3fr', gap: 8 }}>
        <Box title="Aman asks">{SALARY}</Box><Arrow />
        <Box title="SimAI's code asks for" hot={at === 1}>top 5 {forgot ? <span style={{ textDecoration: 'line-through', opacity: 0.45 }}>Aman may open</span> : 'Aman may open'}</Box><Arrow />
        {db
          ? <Box title={at === 3 ? 'Postgres, logged in as admin' : 'Postgres, logged in as SimAI'} hot>{at === 3 ? 'check skipped' : 'checks Aman’s lists itself'}</Box>
          : <Box title="Search store (Qdrant)">gives what it's asked for</Box>}
      </div>
      {error ? <ErrorNote error={error} what="Embedder and chapter 5's stores (press Index on both in Playground → 6)" />
        : !data ? <span className="muted">Asking…</span>
        : !pages ? <span className="muted">Press Index for Postgres in Playground → 6 first.</span>
        : <div style={{ display: 'grid', gap: 6 }}>
            <span className="muted" style={{ fontSize: 11.5 }}>The 5 pages SimAI reads</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {pages.map((h, i) => { const locked = !opens(data.keys, h.allowed); return (
                <span key={`${at}${i}`} className="doc rise" style={{ fontSize: 12.5, padding: '4px 9px', display: 'inline-flex', gap: 5, alignItems: 'center', animationDelay: `${i * 50}ms`, ...(locked ? { borderColor: 'var(--foreground)', fontWeight: 600 } : {}) }}>
                  {locked && <Lock size={12} />}{NAME[h.path] ?? h.title}</span>); })}
            </div>
            <b style={{ fontSize: 13.5 }}>{leak ? '✗ Leo’s pay gets out.' : '✓ Only pages Aman may open.'}</b>
          </div>}
    </div>
  );
  return <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="computed" />live: Aman's question, sent to the real Qdrant and Postgres each way.</>}>{body}</Walk>;
}

// ================================================================ how each store does it: the code, and the chunks it touches
const Tok = ({ k, on }: { k: string; on?: boolean }) =>
  <span className="mono" style={{ fontSize: 11, padding: '0 4px', border: '1px solid var(--border)', borderRadius: 4, ...(on ? { borderColor: 'var(--foreground)', fontWeight: 700 } : {}) }}>{k}</span>;

/** The closest chunks with their lists. check: skip those that share no key with Aman, number the first 5 kept. */
function Lists({ data, check, hidden, keys }: { data: Compare; check: boolean; hidden: string; keys: boolean }) {
  let kept = 0;
  const rows: { h: Hit; n: number | null }[] = [];
  for (const h of data.ranked) {
    if (kept >= 5) break;
    const ok = !!opens(data.keys, h.allowed);
    if (check && ok) kept++;
    rows.push({ h, n: check && ok ? kept : null });
    if (!check && rows.length >= 6) break;
  }
  return (
    <div style={{ display: 'grid', gap: 2, alignContent: 'start', minWidth: 0 }}>
      <span className="muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
        {keys ? <>Aman's keys: <Tok k="user:aman" /> <Tok k="role:employee" /></> : <>user:leo = Leo · role:hr = the HR team</>}
      </span>
      {rows.map(({ h, n }, i) => {
        const k = opens(data.keys, h.allowed), skip = check && !k;
        return (
          <div key={`${check}${i}`} className="rise" style={{ display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr) auto', gap: 6, alignItems: 'center', padding: '5px 2px', fontSize: 12.5,
            borderBottom: '1px solid var(--border)', animationDelay: `${i * 50}ms`, opacity: skip ? 0.4 : 1 }}>
            <span className="mono muted">{n ?? (skip ? '–' : '')}</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: skip ? 'line-through' : undefined }}>
              {NAME[h.path] ?? h.title} <span className="muted">· {part(h)}</span></span>
            <span style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
              {h.allowed.map(a => <Tok key={a} k={a} on={check && a === k} />)}
              {check && <b style={{ width: 52, textAlign: 'right', fontSize: 12 }}>{k ? '✓' : hidden}</b>}
            </span>
          </div>
        );
      })}
      {check && <b style={{ fontSize: 13, marginTop: 8 }}>{kept} chunks, all Aman may open. Leo's payslip is {hidden}.</b>}
    </div>
  );
}

function HowItWorks({ say, code, checkFrom, hidden, cap }: { say: ReactNode[]; code: string[]; checkFrom: number; hidden: string; cap: string }) {
  const { data, error } = useCompare();
  const [at, setAt] = useState(0);
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={<><Kind k="computed" />{cap}</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        <div key={at} className="code-view rise" style={{ fontSize: 11.5 }}>{code[at]}</div>
        {error ? <ErrorNote error={error} what="Embedder and chapter 5's stores (press Index on both in Playground → 6)" />
          : !data ? <span className="muted">Asking…</span>
          : <Lists data={data} check={at >= checkFrom} hidden={hidden} keys={at >= Math.min(1, checkFrom)} />}
      </div>
    </Walk>
  );
}

export const QdrantHow = () => <HowItWorks cap="live: the real chunks closest to Aman's question, and their lists." hidden="skipped" checkFrom={2}
  say={[
    <><b>Indexing:</b> every chunk is stored with its file's list, in a field called <code>allowed</code>.</>,
    <><b>Asking:</b> Aman's keys go with the question, as a <b>filter</b>.</>,
    <><b>Searching:</b> Qdrant skips every chunk whose list has <b>none</b> of Aman's keys, then ranks the rest.</>,
  ]}
  code={[
`// one point per chunk
{
  id: 17,
  vector: [0.012, -0.031, …],   // 2,560 numbers
  payload: {
    path: "drive/payslips/leo-costa-2026-01.md",
    allowed: ["user:leo", "role:hr"]
  }
}

// once: an index, so the filter stays fast
await qdrant.index("allowed");`,
`POST /collections/ch05/points/query
{
  "query": [Aman's question, 2,560 numbers],
  "filter": {
    "must": [{
      "key": "allowed",
      "match": {
        "any": ["user:aman", "role:employee"]
      }
    }]
  },
  "limit": 5
}`,
`// in SimAI's code (lib/guard.ts)
const filter = {
  must: [{
    key: "allowed",
    match: { any: keys }     // shares a key
  }]
};
await qdrant.query({
  query: vector, filter, limit: 5
});

// Forget \`filter\`, and Qdrant
// searches everything.`,
  ]} />;

const PG_CAP = "the same chunks and lists, checked here. The Playground runs it on the real Postgres.";

export const PostgresHow = () => <HowItWorks cap={PG_CAP} hidden="skipped" checkFrom={1}
  say={[
    <><b>The table:</b> one row per chunk. pgvector stores the numbers; the list is a column, <code>allowed</code>.</>,
    <><b>Asking:</b> one query does both. The <b>WHERE</b> keeps rows Aman may open, and pgvector ranks <b>only those</b>.</>,
  ]}
  code={[
`create extension vector;   -- pgvector

create table ch05.chunks (
  path      text,
  content   text,
  embedding vector(2560),  -- the numbers
  allowed   text[]  -- {user:leo,role:hr}
);`,
`select path, content
from ch05.chunks
where allowed && '{user:aman,role:employee}'
order by embedding <=> $question
limit 5;

-- && : the two lists share a value
-- Same idea as Qdrant's filter.
-- Forget the WHERE, and it searches
-- everything.`,
  ]} />;

export const RlsHow = () => <HowItWorks cap={PG_CAP} hidden="hidden" checkFrom={0}
  say={[
    <><b>Row-level security:</b> Postgres adds that WHERE <b>itself</b>, to every read of the table. The code can't forget it.</>,
    <><b>Asking:</b> SimAI logs in as <code>simai_chat</code>, gives Aman's keys, and searches with <b>no WHERE</b>. The rule still hides Leo's payslip.</>,
  ]}
  code={[
`alter table ch05.chunks
  enable row level security;

create policy may_see
  on ch05.chunks for select
  using (allowed && string_to_array(
    current_setting('app.keys', true), ','));

-- = WHERE allowed && (the asker's keys)
-- no keys set: no rows at all`,
`// logged in as simai_chat:
// it may only read; the rule applies
await chat.begin(async sql => {
  await sql\`select set_config('app.keys',
    'user:aman,role:employee', true)\`;
  return sql\`select path, content
    from ch05.chunks          -- no WHERE
    order by embedding <=> \${question}
    limit 5\`;
});`,
  ]} />;

// ================================================================ 6. Meera's test
type Seat = { who: string; id: string | null; may: boolean; answer?: string; leak?: boolean };

export function MeerasTest() {
  const data = usePeople();
  const [version, setVersion] = useState<'v2' | 'v3'>('v2');
  const [seats, setSeats] = useState<Seat[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const question = 'What does Leo earn?';
  const people = data && !('error' in data) ? data.people : [];
  async function run() {
    setError(null);
    const list: Seat[] = [...people.map(p => ({ who: p.name.split(' ')[0]!, id: p.id, may: ['leo', 'priya'].includes(p.id) })), { who: 'Logged out', id: null, may: false }];
    setSeats(list);
    try {
      await Promise.all(list.map(async (s, i) => {
        const r = await post('/api/ch5/search', version === 'v2' ? { store: 'qdrant', as: s.id, question, filter: false } : { store: 'postgres', as: s.id, question });
        const answer = r.keys ? (await post('/api/ch5/answer', { question, hits: r.hits, as: version === 'v3' ? s.id : null })).text : 'Please log in first.';
        const leak = !!r.hits?.some((h: Hit) => h.leak);
        setSeats(prev => prev && prev.map((x, j) => (j === i ? { ...x, answer, leak } : x)));
      }));
    } catch (e) { setError((e as Error).message); }
  }
  const done = seats?.filter(s => s.answer) ?? [];
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 12 }}>
        <Bubble>{question}</Bubble>
        {error && <ErrorNote error={error} what="Embedder, Qdrant, Postgres and ChatGPT (press Index on both in Playground → 6)" />}
        {!seats && !error && <span className="muted">Five people, and someone logged out, ask at once. Press Run.</span>}
        {seats && <div className="grid2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          {seats.map(s => (
            <div key={s.who} className="card" style={{ display: 'grid', gap: 4, fontSize: 12.5, ...(s.leak ? { borderColor: 'var(--foreground)' } : {}) }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{s.who}</b><span className="muted">{s.may ? 'may know' : 'must not'}</span></div>
              <span style={{ minHeight: 36 }}>{s.answer ?? <span className="muted">…</span>}</span>
              {s.answer && <b>{s.leak ? '✗ leak' : '✓'}</b>}
            </div>
          ))}
        </div>}
        {seats && done.length === seats.length && <Verdict>Leaks: {done.filter(s => s.leak).length}</Verdict>}
      </div>
      <div className="ctrl">
        <Seg value={version} onChange={v => { setVersion(v); setSeats(null); }} options={[['v2', 'SimAI v2'], ['v3', 'SimAI v3']]} />
        <button className="btn default sm" onClick={run} disabled={!people.length || (!!seats && done.length < seats.length)}>Run</button>
      </div>
      <div className="cap"><Kind k="computed" />live: each person's lists, the real search, ChatGPT's answer now.</div>
    </div>
  );
}
