// The real system behind the lessons: what runs where, and the live database and queues.
import { useEffect, useState } from 'react';
import { DbView, QueueView } from '../workbench.tsx';
import { Figure, VectorStrip } from './kit.tsx';

// Each piece of the system, from the chapter that first needs it. `status` is its id in /api/status.
type Piece = { name: string; is: string; job: string; where: string; from: number; status?: string; group: 'you' | 'app' | 'data' | 'model' };
const PIECES: Piece[] = [
  { name: 'Browser', is: 'this page (React)', job: 'Where you ask, and see answers and sources.', where: 'app/web/', from: 1, group: 'you' },
  { name: 'Node.js', is: 'runs our TypeScript', job: 'The server: serves this page, runs every step, talks to everything below.', where: 'app/server.ts · :4002', from: 1, group: 'app' },
  { name: 'ChatGPT', is: 'a large LLM, in the cloud', job: 'Writes the answers. Reached through your signed-in account.', where: 'lib/ai.ts', from: 1, status: 'chat', group: 'model' },
  { name: 'Small LLM', is: 'Qwen3 0.6B, on your Mac', job: 'Shows how a model picks the next word (chapter 1 only).', where: 'llama-server · :8084', from: 1, status: 'nextWord', group: 'model' },
  { name: 'Embedding model', is: 'Qwen3-Embedding 4B, on your Mac', job: 'Turns text into 2,560 numbers.', where: 'llama-server · :8082', from: 3, status: 'embedder', group: 'model' },
  { name: 'Postgres + pgvector', is: 'a database, with vectors added', job: 'Keeps files, chunks and their numbers; finds the closest.', where: 'Podman · :5433', from: 4, status: 'postgres', group: 'data' },
  { name: 'Docling', is: 'a document reader', job: 'Reads scanned PDFs (pictures of text).', where: 'Podman · :5001', from: 4, status: 'docling', group: 'data' },
  { name: 'Redis + BullMQ', is: 'fast memory + a job queue', job: 'Holds the waiting jobs, so workers do the slow work later.', where: 'Podman · :6379 · lib/queue.ts', from: 5, status: 'redis', group: 'data' },
  { name: 'Small embedder', is: 'Qwen3-Embedding 0.6B', job: 'A 5× faster, slightly worse embedder, to compare.', where: 'llama-server · :8083', from: 8, status: 'embedderSmall', group: 'model' },
  { name: 'Reranker', is: 'Qwen3-Reranker 0.6B', job: 'Reads question + chunk together: does this answer it?', where: 'llama-server · :8081', from: 9, status: 'reranker', group: 'model' },
];
const GROUPS: [Piece['group'], string][] = [['you', 'You'], ['app', 'Our code'], ['data', 'Where data lives'], ['model', 'The models']];

export function Stack({ arg = '11' }: { arg?: string }) {
  const ch = Number(arg);
  const [up, setUp] = useState<Record<string, boolean> | null>(null);
  const [picked, setPicked] = useState<Piece | null>(null);
  useEffect(() => { fetch('/api/status').then(r => r.json()).then(setUp).catch(() => setUp({})); }, []);
  const shown = PIECES.filter(p => p.from <= ch);
  return (
    <Figure caption={<>Everything the course runs on, as of this chapter. <b>New</b> = added in this chapter. Click a piece.</>}>
      <div className="stack">
        {GROUPS.map(([g, label]) => {
          const ps = shown.filter(p => p.group === g);
          return ps.length ? <div key={g} className="stack-row">
            <div className="stack-label">{label}</div>
            <div className="stack-pieces">{ps.map(p => (
              <button key={p.name} className={`stack-piece ${picked === p ? 'on' : ''}`} onClick={() => setPicked(picked === p ? null : p)}>
                <b>{p.status && <i className={`dot ${up?.[p.status] ? 'ok' : up ? 'off' : ''}`} title={up?.[p.status] ? 'running' : 'not running'} />}{p.name}</b>
                <span>{p.is}</span>
                {p.from === ch && ch > 1 && <span className="tag">new</span>}
              </button>
            ))}</div>
          </div> : null;
        })}
      </div>
      <div className="card" style={{ marginTop: 10, minHeight: 56, fontSize: 12.5 }}>
        {picked ? <><b>{picked.name}</b>: {picked.job} <span className="mono muted">{picked.where}</span></> : <span className="muted">A dot shows whether it's running right now.</span>}
      </div>
    </Figure>
  );
}

/** The real database right now, as of a chapter: `db 04-documents-chunks`. Updates live, so running a step shows rows arrive. */
export function DbLive({ arg = '04' }: { arg?: string }) {
  const [ch, ...tables] = arg.split('-');
  return <div className="figure"><DbView live folder={ch!.padStart(2, '0')} only={tables} /></div>;
}

/** The real queues right now. */
export function QueuesLive() {
  return <div className="figure"><QueueView live /></div>;
}

type VChunk = { n: number; heading: string; content: string; vector: number[]; sameText?: boolean; match?: number };
type Version = { version: number; status: string; chunks: VChunk[] };

/** The real stored versions of one policy, side by side: which chunks changed, and how close their numbers are. */
export function DocVersions() {
  const [data, setData] = useState<{ path: string; versions: Version[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { fetch('/api/viz/versions').then(async r => { const j = await r.json(); r.ok ? setData(j) : setError(j.error); }, e => setError(String(e))); }, []);
  if (error) return <div className="figure"><div className="stage muted">Postgres isn't answering ({error}). Start it on the Setup page.</div></div>;
  if (!data) return <div className="figure"><div className="stage muted">Reading Postgres…</div></div>;
  if (data.versions.length < 2) return <div className="figure"><div className="stage muted">Only one version stored yet. Run step 15 to upload version 2.</div></div>;
  const [a, b] = data.versions.slice(-2) as [Version, Version];
  return (
    <Figure caption={<>The real rows in Postgres for <span className="mono">{data.path}</span>. Only <b>{b.chunks.filter(c => !c.sameText).length}</b> of {b.chunks.length} chunks changed. <b>Match</b> = how close the two vectors are (1 = the same numbers). Search reads only <b>current</b>.</>}>
      <div className="vers">
        <div className="vers-row head"><span>chunk</span><span>version {a.version} · {a.status}</span><span>version {b.version} · {b.status}</span><span>match</span></div>
        {b.chunks.map(c => {
          const old = a.chunks.find(x => x.n === c.n);
          return (
            <div key={c.n} className={`vers-row ${c.sameText ? 'faint' : 'changed'}`}>
              <span><b>{c.heading}</b><br /><span className="muted">{c.sameText ? 'same text' : 'text changed'}</span></span>
              <span className="vers-cell"><span className="clip2">{old?.content}</span><VectorStrip values={old?.vector ?? []} /></span>
              <span className="vers-cell"><span className="clip2">{c.content}</span><VectorStrip values={c.vector} /></span>
              <span className="mono">{c.match?.toFixed(3) ?? '–'}</span>
            </div>
          );
        })}
      </div>
    </Figure>
  );
}
