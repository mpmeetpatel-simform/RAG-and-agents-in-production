// Phase "Real world": chapter 8 (indexes, vector size), 10 (tenants, RLS), 11 (versions).
import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Calls, type Call } from '../calls.tsx';
import { Bar, ErrorNote, Figure, Range, RunBar, Seg, useApi, useRun } from './kit.tsx';
import real from './real.json';

// ---------- 09 · HNSW: hop through a graph of neighbours instead of reading everything ----------
function seeded(n: number) { let s = n; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const N = 140;
const POINTS = (() => { const r = seeded(7); return Array.from({ length: N }, () => [20 + r() * 560, 15 + r() * 230] as [number, number]); })();
const d2 = (a: [number, number], b: [number, number]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
// each chunk links to its 5 nearest, plus one long link (HNSW's upper layers do this): the whole map stays reachable
const NEAR = 5; // the first 5 links of each dot are its close neighbours; any after that are long jumps
const LINKS = (() => {
  const r = seeded(11);
  const links = POINTS.map((p, i) => POINTS.map((q, j) => [j, d2(p, q)] as const).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, NEAR).map(([j]) => j));
  links.forEach((l, i) => { const far = Math.floor(r() * N); if (far !== i && !l.includes(far)) { l.push(far); links[far]!.push(i); } });
  return links;
})();

function hnswSearch(q: [number, number], ef: number) {
  const visited = new Set<number>([0]);
  let cand = [0], best = [0];
  const from = new Map<number, number>(); // which dot led the search to this one
  while (cand.length) {
    cand.sort((a, b) => d2(POINTS[a]!, q) - d2(POINTS[b]!, q));
    const c = cand.shift()!;
    if (best.length >= ef && d2(POINTS[c]!, q) > d2(POINTS[best[best.length - 1]!]!, q)) break;
    for (const nb of LINKS[c]!) {
      if (visited.has(nb)) continue;
      visited.add(nb);
      from.set(nb, c);
      cand.push(nb); best.push(nb);
      best.sort((a, b) => d2(POINTS[a]!, q) - d2(POINTS[b]!, q));
      best = best.slice(0, ef);
    }
  }
  const route = [best[0]!];
  while (from.has(route[0]!)) route.unshift(from.get(route[0]!)!);
  return { found: best.slice(0, 5), visited, route };
}

// IVFFlat: sort the chunks into 10 groups once (k-means), then a search reads only the groups whose centre is closest.
const GROUPS = 10;
const IVF = (() => {
  let centres = Array.from({ length: GROUPS }, (_, g) => POINTS[Math.floor((g * N) / GROUPS)]!);
  let of: number[] = [];
  for (let round = 0; round < 12; round++) {
    of = POINTS.map(p => centres.map((c, g) => [g, d2(p, c)] as const).sort((a, b) => a[1] - b[1])[0]![0]);
    centres = centres.map((c, g) => {
      const mine = POINTS.filter((_, i) => of[i] === g);
      return mine.length ? [mine.reduce((s, p) => s + p[0], 0) / mine.length, mine.reduce((s, p) => s + p[1], 0) / mine.length] as [number, number] : c;
    });
  }
  return { centres, of };
})();

function ivfSearch(q: [number, number], probes: number) {
  const checked = IVF.centres.map((c, g) => [g, d2(c, q)] as const).sort((a, b) => a[1] - b[1]).slice(0, probes).map(([g]) => g);
  const visited = new Set(checked.flatMap(g => POINTS.map((_, i) => i).filter(i => IVF.of[i] === g)));
  const found = [...visited].sort((a, b) => d2(POINTS[a]!, q) - d2(POINTS[b]!, q)).slice(0, 5);
  return { found, visited, route: [] as number[], checked };
}

// arg "ivf": the IVFFlat slide, which adds a third way and starts on it.
export function Hnsw({ arg }: { arg?: string }) {
  const withIvf = arg === 'ivf';
  const [q, setQ] = useState<[number, number]>([470, 190]);
  const [ef, setEf] = useState(5);
  const [probes, setProbes] = useState(1);
  const [mode, setMode] = useState<'e' | 'h' | 'i'>(withIvf ? 'i' : 'e');
  const exact = mode === 'e';
  const truth = useMemo(() => POINTS.map((_, i) => i).sort((a, b) => d2(POINTS[a]!, q) - d2(POINTS[b]!, q)).slice(0, 5), [q]);
  const { found, visited, route, checked = [] } = useMemo<{ found: number[]; visited: Set<number>; route: number[]; checked?: number[] }>(() => (exact ? { found: truth, visited: new Set(POINTS.map((_, i) => i)), route: [] } : mode === 'h' ? hnswSearch(q, ef) : ivfSearch(q, probes)), [q, ef, probes, mode, exact, truth]);
  const recall = found.filter(f => truth.includes(f)).length / 5;
  const order = useMemo(() => [...visited], [visited]);
  const run = useRun(2, [99999, 500]);
  const [seen, setSeen] = useState(0); // chunks looked at so far, in the order the search looked at them
  useEffect(() => {
    if (run.at !== 0) { setSeen(run.at > 0 ? order.length : 0); return; }
    if (run.paused) return;
    if (seen >= order.length) { const t = setTimeout(run.advance, 300); return () => clearTimeout(t); }
    const t = setTimeout(() => setSeen(Math.min(order.length, seen + Math.max(1, Math.round(order.length / 40)))), 45); return () => clearTimeout(t);
  }, [run.at, run.paused, seen, order.length]);
  const looked = new Set(order.slice(0, seen));
  const done = run.done;
  return (
    <Figure
      controls={<>
        <Seg value={mode} onChange={v => { setMode(v); run.reset(); }} options={[['e', 'Exact: read everything'], ['h', 'HNSW: hop through neighbours'], ...(withIvf ? [['i', 'IVFFlat: check the nearest groups'] as ['i', string]] : [])]} />
        {mode === 'h' && <Range label="ef_search (shortlist size)" value={ef} min={1} max={40} onChange={v => { setEf(v); run.reset(); }} />}
        {mode === 'i' && <Range label="Groups checked (probes)" value={probes} min={1} max={GROUPS} onChange={v => { setProbes(v); run.reset(); }} show={v => `${v} of ${GROUPS}`} />}
        <RunBar stages={[`Look at chunks (${seen}/${N})`, 'Keep the closest 5']} run={run} label="Search" />
      </>}
      caption={!done ? <>Each dot is a chunk; ◎ is the question. <b>Click anywhere</b> to move it, then press <b>Search</b> and watch which chunks get looked at.</> : <><b>Click anywhere</b> to move the question (◎). {exact ? <>Exact search checks every dot.</> : mode === 'h' ? <>HNSW hops to whichever linked dot is closer: long jumps, then short steps.</> : <>IVFFlat sorted the dots into {GROUPS} groups once. It read only the <b>{probes}</b> group{probes === 1 ? '' : 's'} whose centre (+) is closest. {recall < 1 ? <>A true neighbour sat in a group it didn't read: check more groups.</> : <>Every true neighbour was in a group it read.</>}</>} It looked at <b>{visited.size}</b> of {N} and found <b>{recall * 5} of the 5</b>. Dashed ring = missed.</>}>
      <svg viewBox="0 0 600 260" onClick={e => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); run.reset(); setQ([((e.clientX - r.left) / r.width) * 600, ((e.clientY - r.top) / r.height) * 260]); }} style={{ cursor: 'crosshair' }}>
        {mode === 'i' && POINTS.map((p, i) => { const c = IVF.centres[IVF.of[i]!]!; return <line key={`g${i}`} x1={p[0]} y1={p[1]} x2={c[0]} y2={c[1]} stroke="var(--border)" />; })}
        {mode === 'i' && IVF.centres.map((c, g) => <text key={`c${g}`} x={c[0]} y={c[1] + 4} textAnchor="middle" fontSize={done && checked.includes(g) ? 16 : 12} fontWeight={done && checked.includes(g) ? 700 : 400} fill={done && checked.includes(g) ? 'var(--foreground)' : 'var(--muted-foreground)'}>+</text>)}
        {mode === 'h' && LINKS.map((ls, i) => ls.slice(0, NEAR).map(j => <line key={`${i}-${j}`} x1={POINTS[i]![0]} y1={POINTS[i]![1]} x2={POINTS[j]![0]} y2={POINTS[j]![1]} stroke="var(--border)" />))}
        {done && route.length > 1 && <polyline className="rise" points={route.map(i => POINTS[i]!.join(',')).join(' ')} fill="none" stroke="var(--foreground)" strokeWidth={1.8} strokeLinejoin="round" />}
        {POINTS.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={done && found.includes(i) ? 5 : 3}
            fill={done && found.includes(i) ? 'var(--foreground)' : looked.has(i) ? 'var(--muted-foreground)' : 'var(--border)'} />
        ))}
        {done && truth.filter(t => !found.includes(t)).map(t => <circle key={t} cx={POINTS[t]![0]} cy={POINTS[t]![1]} r={7} fill="none" stroke="var(--foreground)" strokeDasharray="2 2" />)}
        {mode === 'h' && <><circle cx={POINTS[0]![0]} cy={POINTS[0]![1]} r={8} fill="none" stroke="var(--muted-foreground)" />
        <text x={POINTS[0]![0] + 10} y={POINTS[0]![1] + 4} fontSize={10} fill="var(--muted-foreground)">start</text></>}
        <circle cx={q[0]} cy={q[1]} r={6} fill="var(--background)" stroke="var(--foreground)" strokeWidth={2.5} />
      </svg>
    </Figure>
  );
}

// ---------- 09 · How big are the vectors, and what does shrinking cost? ----------
const SHAPES = [
  { id: 'full', name: '2,560 numbers, full precision', dims: 2560, bytes: 4, recall: 0.95, note: 'measured: exact search' },
  { id: 'half', name: '2,560 numbers, half precision', dims: 2560, bytes: 2, recall: 0.95, note: 'measured: HNSW on halfvec' },
  { id: 'first', name: 'First 1,024 numbers (Matryoshka)', dims: 1024, bytes: 4, recall: 0.93, note: 'measured: exact search' },
  { id: 'small', name: 'Smaller model (0.6B), 1,024', dims: 1024, bytes: 4, recall: 0.89, note: 'measured: exact search, 5× faster to embed' },
];

export function VectorSize() {
  const [chunks, setChunks] = useState(6); // 10^x
  const n = 10 ** chunks;
  const size = (b: number) => (b > 1e12 ? `${(b / 1e12).toFixed(1)} TB` : b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(0)} MB` : `${(b / 1e3).toFixed(0)} KB`);
  const max = 2560 * 4 * n;
  return (
    <Figure
      controls={<Range label="Chunks" value={chunks} min={3} max={8} step={0.5} onChange={setChunks} show={() => Math.round(n).toLocaleString('en')} />}
      caption={<>Size per chunk, and recall@5. Half precision is free; fewer numbers or a smaller model cost a little.</>}>
      <div style={{ display: 'grid', gap: 8 }}>
        {SHAPES.map(s => (
          <div key={s.id} style={{ display: 'grid', gridTemplateColumns: '230px 1fr 80px 70px', gap: 10, alignItems: 'center' }}>
            <span>{s.name}<div className="muted" style={{ fontSize: 11 }}>{s.note}</div></span>
            <Bar value={(s.dims * s.bytes * n) / max} />
            <b className="mono">{size(s.dims * s.bytes * n)}</b>
            <span className="mono">{s.recall.toFixed(2)}</span>
          </div>
        ))}
        <div className="lbl" style={{ justifySelf: 'end' }}>size · recall@5</div>
      </div>
    </Figure>
  );
}

// ---------- 10 · The index shortlist, then the filter: who's left? ----------
const TOTAL = real.tenants.reduce((s, t) => s + t.chunks, 0);

export function FilterFirst() {
  const [who, setWho] = useState('globex');
  const [iterative, setIterative] = useState(false);
  const own = real.tenants.find(t => t.tenant === who)!.chunks;
  // an example shortlist: a company with a handful of chunks gets at most a place or so among the 40
  const shortlist = Array.from({ length: 40 }, (_, i) => (who !== 'simform' && i === 17 ? who : 'simform'));
  const kept = shortlist.filter(t => t === who).length;
  const results = iterative ? Math.min(10, own) : Math.min(10, kept);
  const run = useRun(3, [900, 900, 500]);
  return (
    <Figure
      controls={<>
        <Seg value={who} onChange={v => { setWho(v); run.reset(); }} options={real.tenants.map(t => [t.tenant, `Asked by ${t.tenant}`] as [string, string])} />
        <Seg value={iterative ? 'y' : 'n'} onChange={v => { setIterative(v === 'y'); run.reset(); }} options={[['n', 'Filter after the shortlist'], ['y', 'Iterative scan']]} />
      </>}
      caption={!run.done ? <>{who} asks a question and wants 10 results. Press <b>Search</b>.</> : iterative
        ? <>Iterative scan: when the filter leaves too few, the index <b>keeps fetching</b> until it has 10, runs out, or hits its scan limit. {who} gets <b>{results}</b> results.</>
        : <>The index fetches the 40 nearest chunks from <b>everyone</b>, then the filter removes other companies. Simform has {real.tenants[0]!.chunks.toLocaleString('en')} of {TOTAL.toLocaleString('en')} chunks, so for {who} almost nothing survives: <b>{results}</b> result{results === 1 ? '' : 's'} instead of 10.</>}>
      <RunBar stages={['Index fetches the 40 nearest', `Keep only ${who}'s`, iterative ? 'Fetch more until 10' : 'Return what is left']} run={run} label="Search" />
      <div className="lbl" style={{ marginBottom: 6 }}>The 40 nearest chunks: an example. {who} owns {own.toLocaleString('en')} of {TOTAL.toLocaleString('en')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(20, 1fr)', gap: 3, opacity: run.at < 0 ? 0.25 : 1 }}>
        {shortlist.map((t, i) => {
          const sorted = run.at >= 1, mine = t === who;
          return <div key={i} title={t} className="mono" style={{ fontSize: 9, textAlign: 'center', padding: '4px 0', borderRadius: 3, border: '1px solid var(--border)', background: sorted && mine ? 'var(--foreground)' : 'var(--background)', color: sorted && mine ? 'var(--background)' : 'var(--muted-foreground)', opacity: sorted && !mine ? 0.3 : 1, textDecoration: sorted && !mine ? 'line-through' : 'none', transition: 'all .3s' }}>{run.at < 0 ? '' : t[0]!.toUpperCase()}</div>;
        })}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 50px', gap: 10, alignItems: 'center', marginTop: 12 }}>
        <span>Results for {who}</span>{run.done ? <><Bar value={results / 10} /><b className="mono">{results}/10</b></> : <><span /><span className="mono muted">…</span></>}
      </div>
    </Figure>
  );
}

// ---------- 06 · Who may see what: company (tenant) and group (HR), live ----------
type Seen = { title: string; heading: string; score: number; tenant: string; groups: string[] };
const PEOPLE: [string, string, string, string[]][] = [['simform', 'Simform employee', 'simform', []], ['simform-hr', 'Simform HR', 'simform', ['hr']], ['globex', 'Globex employee', 'globex', []], ['globex-hr', 'Globex HR', 'globex', ['hr']]];
const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

export function WhoSees() {
  const [q, setQ] = useState('What are the salary bands for a senior engineer?');
  const [asked, setAsked] = useState<string | null>(null);
  const [who, setWho] = useState('globex');
  const [filter, setFilter] = useState(false);
  const { data, error, loading } = useApi<{ lists: Record<string, Seen[]>; calls: Call[] }>('/api/viz/who', asked === null ? null : { question: asked }, 0);
  const [, name, tenant, groups] = PEOPLE.find(p => p[0] === who)!;
  // Why this person may not read a row: another company's, or a group they're not in. Null = allowed.
  const why = (r: Seen) => r.tenant !== tenant ? `${cap(r.tenant)}'s` : r.groups.length && !r.groups.some(g => groups.includes(g)) ? `${r.groups.join(', ').toUpperCase()} only` : null;
  const rows = data ? data.lists[filter ? who : 'none'] ?? [] : [];
  const blocked = rows.filter(why).length;
  return (
    <Figure
      controls={<>
        <input className="field" style={{ flex: 1, minWidth: 220 }} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && setAsked(q)} />
        <button className="btn default sm" onClick={() => setAsked(q)} disabled={!q.trim() || loading && asked !== null}><Search />Search</button>
        <Seg value={who} onChange={setWho} options={PEOPLE.map(([id, n]) => [id, n] as [string, string])} />
        <Seg value={filter ? 'y' : 'n'} onChange={v => setFilter(v === 'y')} options={[['n', 'No filter'], ['y', 'Filter by who is asking']]} />
      </>}
      caption={!data ? <>Four people, one shared table. Press <b>Search</b>, then switch who is asking.</>
        : filter ? <><b>{name}</b> gets only rows from <b>{cap(tenant)}</b>{groups.length ? <>, including HR-only ones</> : <>, and no HR-only rows</>}. Switch person: same question, different answers.</>
        : <>No filter: everyone gets the same top 5. For <b>{name}</b>, <b>{blocked} of 5</b> are rows they must not see.</>}
      behind={data && <Calls calls={data.calls} />}>
      {error ? <ErrorNote error={error} what="database" /> : (
        <div style={{ display: 'grid', gap: 4, opacity: data ? 1 : 0.3 }}>
          {!data && <span className="muted" style={{ fontSize: 12 }}>{asked ? 'Searching as 4 people…' : 'Nothing searched yet.'}</span>}
          {rows.map((r, i) => {
            const no = why(r);
            return (
              <div key={`${filter}-${who}-${i}`} className="doc rise" style={{ display: 'grid', gridTemplateColumns: '92px 1fr 110px', gap: 8, alignItems: 'center', ...(no ? { outline: '1px solid var(--foreground)' } : {}) }}>
                <span className="mono muted" style={{ whiteSpace: 'nowrap' }}>{r.tenant}{r.groups.length ? ` · ${r.groups.join(',')}` : ''}</span>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.heading}</span>
                <b style={{ textAlign: 'right', fontSize: 12 }}>{no ? `✗ ${no}` : <span className="muted">✓ allowed</span>}</b>
              </div>
            );
          })}
        </div>
      )}
    </Figure>
  );
}

// ---------- 10 · Row-Level Security: a lock, not a sign ----------
const ROWS = [
  { tenant: 'simform', text: 'Full-time staff get 25 days of annual leave.' },
  { tenant: 'simform', text: 'Salary bands: Senior €62,000–€80,000.', groups: 'hr' },
  { tenant: 'globex', text: 'Globex staff get 28 days of leave.' },
  { tenant: 'initech', text: 'Initech: 22 days of paid time off.' },
];

export function Rls() {
  const [forgot, setForgot] = useState(true);
  const [rls, setRls] = useState(false);
  const run = useRun(2, [900, 400]);
  const shown = run.done ? ROWS.filter(r => (forgot && !rls) || r.tenant === 'globex') : ROWS;
  return (
    <Figure
      controls={<>
        <Seg value={forgot ? 'y' : 'n'} onChange={v => { setForgot(v === 'y'); run.reset(); }} options={[['n', 'Code filters by tenant'], ['y', 'Code forgot the filter']]} />
        <Seg value={rls ? 'y' : 'n'} onChange={v => { setRls(v === 'y'); run.reset(); }} options={[['n', 'RLS off'], ['y', 'RLS on']]} />
        <RunBar stages={['Send the query', 'Rows come back']} run={run} label="Run query" />
      </>}
      caption={!run.done ? <>A Globex employee searches. Every company's rows sit in the same table. Which rows come back? Press <b>Run query</b>.</> : rls ? <>With the lock on, Postgres adds <b>only Globex</b> to every query itself. Forgetting it in code changes nothing.</>
        : forgot ? <>A Globex employee searches, and the code forgot the <b>where</b>. Everyone's rows come back, including Simform's salary bands.</> : <>The code remembered this time. Will it every time?</>}>
      <div className="mono muted" style={{ fontSize: 12, marginBottom: 8 }}>connection: tenant = globex · select * from chunks {forgot ? '' : "where tenant = 'globex'"}</div>
      <div style={{ display: 'grid', gap: 4 }}>
        {ROWS.map((r, i) => {
          const on = shown.includes(r);
          return <div key={i} className={`doc ${run.done && on ? 'rise' : !run.done ? '' : 'faint'}`} style={{ display: 'grid', gridTemplateColumns: '70px 1fr', gap: 8, textDecoration: on ? 'none' : 'line-through' }}><span className="mono muted">{r.tenant}</span><span>{r.text}{r.groups && run.done && on && r.tenant !== 'globex' && <b> ← leak</b>}</span></div>;
        })}
      </div>
    </Figure>
  );
}

// ---------- 11 · New version: reuse unchanged vectors, keep history, search the current one ----------
const V1 = ['Who is eligible: all employees after 6 months.', 'How long: the primary caregiver receives 12 weeks of fully paid parental leave.', 'Partners: 4 weeks of paid leave.', 'How to apply: tell HR 8 weeks before.'];
const V2 = [V1[0]!, 'How long: the primary caregiver receives 20 weeks of fully paid parental leave.', V1[2]!, V1[3]!];

export function Versions() {
  const [step, setStep] = useState(0); // 0 v1 only, 1 v2 uploaded, 2 search
  const [versions, setVersions] = useState(true);
  return (
    <Figure
      controls={<>
        <button className="btn default sm" onClick={() => setStep(Math.min(2, step + 1))} disabled={step === 2}>{step === 0 ? 'Upload version 2' : 'Ask: how long is parental leave?'}</button>
        <button className="btn ghost sm" onClick={() => setStep(0)}>Reset</button>
        <Seg value={versions ? 'y' : 'n'} onChange={v => setVersions(v === 'y')} options={[['n', 'Just add it'], ['y', 'Versions: current / superseded']]} />
      </>}
      caption={step === 0 ? <>Version 1 of the Parental Leave Policy, 4 chunks. HR changes one sentence.</>
        : step === 1 ? <>Each chunk's text is compared with the old one. <b>3 are word-for-word the same</b>: their vectors are reused. Only 1 goes to the embedder.</>
        : versions ? <>Search only uses <b>current</b> chunks: the answer is 20 weeks. Version 1 stays for audits.</> : <>Both versions are in the database and both match the question equally well. Sometimes it says 12, sometimes 20.</>}>
      <div className="grid2">
        <div className="card"><h6>Version 1 {step > 0 && versions && <span className="muted">· superseded</span>}</h6>
          {V1.map((c, i) => <div key={i} className={`doc ${step > 0 && versions ? 'faint' : ''}`} style={{ marginTop: 4, padding: '4px 8px', outline: step === 2 && !versions && i === 1 ? '1px solid var(--foreground)' : 'none' }}>{c}</div>)}
        </div>
        <div className="card" style={{ opacity: step ? 1 : 0.3 }}><h6>Version 2 {step > 0 && versions && <span className="muted">· current</span>}</h6>
          {step > 0 && V2.map((c, i) => (
            <div key={i} className="doc rise" style={{ marginTop: 4, padding: '4px 8px', display: 'grid', gridTemplateColumns: '1fr 78px', gap: 6, outline: step === 2 && i === 1 ? '1px solid var(--foreground)' : 'none' }}>
              <span>{c === V1[i] ? c : <mark>{c}</mark>}</span><span className="mono muted" style={{ fontSize: 11, textAlign: 'right' }}>{c === V1[i] ? 'reused' : 're-embed'}</span>
            </div>
          ))}
        </div>
      </div>
    </Figure>
  );
}
