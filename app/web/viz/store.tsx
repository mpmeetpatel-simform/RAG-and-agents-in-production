// Chapter 4: why the vectors live in Postgres, and what one search really sends to it.
import { useState } from 'react';
import { highlight } from '../highlight.ts';
import { Bar, ErrorNote, Figure, RunBar, Seg, useRun, VectorStrip } from './kit.tsx';

// ---------- Postgres + pgvector vs Postgres + a separate vector database ----------
type Step = { text: string; ok: boolean };
const SCENARIOS: Record<string, { name: string; task: string; pg: Step[]; two: Step[]; pgSays: string; twoSays: string }> = {
  delete: {
    name: 'Delete a file', task: 'HR uploaded salary-bands-2026.xlsx by mistake. Delete it.',
    pg: [{ text: 'begin', ok: true }, { text: "delete from documents where path = 'salary-bands-2026.xlsx'", ok: true }, { text: '-- its chunks and vectors go with it (on delete cascade)', ok: true }, { text: 'commit', ok: true }],
    two: [{ text: "Postgres: delete the document's rows", ok: true }, { text: 'Vector DB: delete the 6 vectors over the network', ok: true }, { text: '… timeout. Did it delete them?', ok: false }],
    pgSays: 'One transaction: everything goes, or nothing does.', twoSays: 'The vectors may still be there, and searchable: salary bands can turn up in answers. You need a retry job to clean up.',
  },
  update: {
    name: 'Update a file', task: 'Parental leave goes from 12 to 20 weeks. Replace the old pieces without a moment where search finds nothing, or both.',
    pg: [{ text: '-- embed version 2 first; searches keep using version 1', ok: true }, { text: 'begin', ok: true }, { text: "insert version 2 and its chunks; mark version 1 'superseded'", ok: true }, { text: 'commit  -- version 2 appears, version 1 steps aside, together', ok: true }],
    two: [{ text: 'Vector DB: write the new vectors', ok: true }, { text: 'Postgres: save version 2, retire version 1', ok: true }, { text: 'Vector DB: delete the old vectors… the job crashes', ok: false }],
    pgSays: 'Readers see version 1 until the commit, then version 2. Never half of each.', twoSays: 'Old and new vectors are both searchable: answers can say 12 weeks and 20 weeks. Order the steps the other way and there is a moment with neither.',
  },
  hr: {
    name: 'Only HR may see it', task: 'Salary bands are for HR only. Nobody else may get them in an answer.',
    pg: [{ text: 'alter table chunks enable row level security', ok: true }, { text: "create policy … using (groups && string_to_array(current_setting('app.groups'), ','))", ok: true }, { text: '-- the app’s database user gets the rule on every query (chapter 6)', ok: true }],
    two: [{ text: 'Copy the allowed groups onto every vector as metadata', ok: true }, { text: 'Someone moves from HR to Sales', ok: true }, { text: 'Update the groups in Postgres and on every vector', ok: false }],
    pgSays: 'Permissions live on the same row as the vector, enforced by the database itself.', twoSays: 'Two copies of who may see what. Miss one update, and the copies disagree.',
  },
  filter: {
    name: 'Filter and join', task: "Search only Legal's current documents, updated this year.",
    pg: [{ text: 'select … from chunks c join documents d on d.id = c.document_id', ok: true }, { text: "where d.status = 'current' and d.team = 'legal' and d.updated_at > '2026-01-01'", ok: true }, { text: 'order by c.embedding <=> $1 limit 5', ok: true }],
    two: [{ text: 'Vector DB: it can filter, but only on fields you copied into it', ok: true }, { text: 'Copy team, status and date onto every vector', ok: true }, { text: 'A document changes: update both, or results are wrong', ok: false }],
    pgSays: 'One query: the filter, the join and the vector search together.', twoSays: 'The filter runs on a second copy of the facts. Skip the copy and you must filter afterwards, which throws results away.',
  },
  backup: {
    name: 'Back up and restore', task: 'The disk died. Restore last night.',
    pg: [{ text: 'pg_dump: text, metadata and vectors in one file', ok: true }, { text: 'restore', ok: true }, { text: '-- all from the same moment', ok: true }],
    two: [{ text: 'Back up Postgres at 02:00', ok: true }, { text: 'Back up the vector DB at 02:20', ok: true }, { text: 'Restore both: 20 minutes of changes exist in only one', ok: false }],
    pgSays: 'One system to back up, monitor, secure and pay for.', twoSays: 'Two systems, two backups taken at different moments, two things that can be down.',
  },
};

export function VectorDb() {
  const [k, setK] = useState('delete');
  const c = SCENARIOS[k]!;
  const n = Math.max(c.pg.length, c.two.length);
  const run = useRun(n + 1, 800);
  const side = (title: string, steps: Step[], says: string, mono: boolean) => {
    const failed = run.done && steps.some(s => !s.ok);
    return (
      <div className={`card ${run.done ? 'on' : ''}`}>
        <h6>{title}</h6>
        <div style={{ display: 'grid', gap: 4 }}>
          {steps.map((s, i) => run.at > i || run.done ? (
            <div key={i} className={`rise ${mono ? 'mono' : ''}`} style={{ fontSize: mono ? 11.5 : 12.5, display: 'grid', gridTemplateColumns: '16px 1fr', gap: 4 }}>
              <span>{s.ok ? '✓' : '✗'}</span><span style={{ fontWeight: s.ok ? 400 : 600 }}>{s.text}</span>
            </div>) : <div key={i} className="muted" style={{ fontSize: 12 }}>…</div>)}
        </div>
        {run.done && <div className="rise" style={{ fontSize: 12.5, marginTop: 8, borderTop: '1px dashed var(--border-strong)', paddingTop: 6 }}><b>{failed ? 'Risk: ' : 'Result: '}</b>{says}</div>}
      </div>
    );
  };
  return (
    <Figure
      controls={<>
        <Seg value={k} onChange={v => { setK(v); run.reset(); }} options={Object.entries(SCENARIOS).map(([id, s]) => [id, s.name] as [string, string])} />
        <RunBar stages={[]} run={run} label="Run it on both" />
      </>}
      caption={<><b>{c.task}</b> {run.done ? 'Switch to another job and run it.' : 'Press Run it on both.'}</>}>
      <div className="grid2" style={{ alignItems: 'start' }}>
        {side('Postgres + pgvector: one system', c.pg, c.pgSays, true)}
        {side('Postgres + a separate vector DB: two systems', c.two, c.twoSays, false)}
      </div>
    </Figure>
  );
}

// ---------- Watch one search: the real SQL, what pgvector does, the rows that come back (live) ----------
type Query = { sql: string; settings: string[]; params: unknown[]; vector: number[]; rows: { id: number; title: string; heading: string; page: number | null; content: string; score: number }[]; chunks: number; embedMs: number; searchMs: number };

export function WatchQuery() {
  const [q, setQ] = useState('How many vacation days do I get?');
  const [data, setData] = useState<Query | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRun(4, [700, 900, 1300, 500], !!data || !!error, 0);
  const go = () => {
    setData(null); setError(null); run.run();
    fetch('/api/viz/query', { method: 'POST', body: JSON.stringify({ question: q }) }).then(r => r.json())
      .then(d => (d.error ? setError(d.error) : setData(d)), e => setError(String(e)));
  };
  return (
    <Figure
      controls={<>
        <input className="field" style={{ flex: 1, minWidth: 220 }} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && !run.running && go()} />
        <RunBar stages={['Question → vector', 'Send the SQL', 'pgvector compares', 'Rows come back']} run={{ ...run, run: go }} label="Search" disabled={!q.trim()} />
      </>}
      caption={run.done && data ? <>Searched <b>{data.chunks.toLocaleString('en')}</b> chunks, 5 closest back in <b>{data.searchMs} ms</b>.</>
        : <>Press <b>Search</b> to see the exact SQL the app sends, and what comes back.</>}>
      {error && <ErrorNote error={error} what="database or embedding model" />}
      <div style={{ display: 'grid', gap: 10 }}>
        <div className={`card ${run.at === 0 ? 'on' : ''}`} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
          <span><span className="lbl">$1 · the question as a vector</span></span>
          {run.at >= 1 && data ? <VectorStrip values={data.vector} /> : <span className="muted">…</span>}
        </div>
        <div className={`card ${run.at === 1 ? 'on' : ''} ${run.at < 1 ? 'faint' : ''}`}>
          <h6>The SQL sent to Postgres</h6>
          {run.at >= 1 && data ? <>
            {data.settings.map(s => <pre key={s} className="sql-box" dangerouslySetInnerHTML={{ __html: highlight(s + ';', 'sql') }} />)}
            <pre className="sql-box rise" dangerouslySetInnerHTML={{ __html: highlight(data.sql, 'sql') }} />
            <div className="mono muted" style={{ fontSize: 11 }}>{data.params.map((p, i) => `$${i + 2} = ${JSON.stringify(p)}`).join(' · ')}</div>
          </> : <span className="muted">…</span>}
        </div>
        <div className={`card ${run.at === 2 ? 'on' : ''} ${run.at < 2 ? 'faint' : ''}`}>
          <h6>What pgvector does</h6>
          {run.at >= 2 && data ? <div style={{ fontSize: 12.5 }}>
            <span className="mono">&lt;=&gt;</span> measures the cosine distance between a row's vector and <span className="mono">$1</span> (0 = same direction), and the 5 closest rows win. {data.settings.length ? <>An index (chapter 8) lets it measure only some of the <b>{data.chunks.toLocaleString('en')}</b> rows.</> : <>It does this for all <b>{data.chunks.toLocaleString('en')}</b> rows.</>} <span className="mono">1 − distance</span> is the score you see below.
          </div> : <span className="muted">…</span>}
        </div>
        <div className={`card ${run.at === 3 ? 'on' : ''} ${run.at < 3 ? 'faint' : ''}`}>
          <h6>Rows that come back</h6>
          {run.at >= 3 && data ? <div style={{ display: 'grid', gap: 3 }}>
            {data.rows.map(r => (
              <div key={r.id} className="rise" style={{ display: 'grid', gridTemplateColumns: '44px 1fr 110px 44px', gap: 8, alignItems: 'center', fontSize: 12 }}>
                <span className="mono muted">#{r.id}</span>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><b>{[...new Set(r.heading.split(' › '))].join(' › ') || r.title}</b> <span className="muted">{r.content}</span></span>
                <Bar value={r.score} /><span className="mono">{r.score.toFixed(2)}</span>
              </div>
            ))}
          </div> : <span className="muted">…</span>}
        </div>
      </div>
    </Figure>
  );
}
