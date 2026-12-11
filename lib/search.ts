// Find the chunks that answer a question.
//   dense   → chapter 5 (meaning)
//   keyword → chapter 10 (exact words, BM25)
//   hybrid  → chapter 10 (both, merged with RRF)
//   rerank  → chapter 10 (hybrid, then a reranker reorders the top 20)
import './env.ts';
import { EMBED_MODEL, embedQuery } from './ai.ts';
import { changed, record, since } from './calls.ts';
import { hasColumn, hasIndex, sql, toVector } from './db.ts';

export type Hit = { id: number; path: string; title: string; heading: string; page: number | null; content: string; score: number; status?: string };
export type Who = { tenant?: string; groups?: string[] };
export type SearchOptions = Who & { k?: number; model?: string; latestOnly?: boolean; vector?: number[] }; // vector: the question, already embedded
export type Mode = 'dense' | 'keyword' | 'hybrid' | 'rerank';

/** Which optional columns exist yet (they arrive in chapters 6 and 7). */
async function schema() {
  return { tenant: await hasColumn('chunks', 'tenant'), groups: await hasColumn('chunks', 'groups'), status: await hasColumn('documents', 'status') };
}
type Schema = Awaited<ReturnType<typeof schema>>;

/**
 * Search queries are built as SQL text with $1, $2… for the values, so the app can show exactly what runs.
 * `param` adds a value and returns its $n.
 */
function builder(first: unknown) {
  const params: unknown[] = [first];
  return { params, param: (v: unknown) => { params.push(v); return `$${params.length}`; } };
}

/** Extra WHERE conditions for tenant, permissions and versions, but only once those columns exist. */
function filters(o: SearchOptions, s: Schema, param: (v: unknown) => string) {
  const where: string[] = [];
  if (o.tenant && s.tenant) where.push(`c.tenant = ${param(o.tenant)}`);
  if (o.groups && s.groups) where.push(`(cardinality(c.groups) = 0 or c.groups && ${param(o.groups)}::text[])`);
  if (o.latestOnly !== false && s.status) where.push(`d.status = 'current'`);
  return where;
}
const columns = (s: Schema) => `c.id, d.path, d.title, c.heading, c.page, c.content, ${s.status ? 'd.status' : 'null::text'} as status`;

export const EF_SEARCH = 200;

/**
 * The exact SQL dense search sends, with $1, $2… for the values. Built as text once, so what the app shows
 * (chapter 5's "Watch the query", the Try it inspector) is what runs.
 */
export async function denseQuery(question: string, o: SearchOptions = {}) {
  const small = !!o.model && o.model !== EMBED_MODEL; // chapter 9 compares a smaller model, stored in embedding_small
  const vector = (!small && o.vector) || (await embedQuery(question, o.model ?? EMBED_MODEL));
  const s = await schema();
  // Chapter 9: pgvector's HNSW index takes up to 2,000 dimensions; ours has 2,560, so the index is built on a
  // half-precision copy (halfvec, up to 4,000). The query must use the same expression to use the index.
  const indexed = !small && (await hasIndex('chunks_hnsw'));
  const { params, param } = builder(toVector(vector));
  const distance = small ? 'c.embedding_small <=> $1::vector' : indexed ? 'c.embedding::halfvec(2560) <=> $1::halfvec(2560)' : 'c.embedding <=> $1::vector';
  const where = filters(o, s, param);
  const text = [
    `select ${columns(s)},`,
    `       1 - (${distance}) as score`,
    'from chunks c join documents d on d.id = c.document_id',
    ...(where.length ? [`where ${where.join('\n  and ')}`] : []),
    `order by ${distance}`,
    `limit ${param(o.k ?? 5)}`,
  ].join('\n');
  // Chapter 7: with a filter, HNSW may find too few matching chunks. Iterative scan keeps looking until it has enough.
  // Chapter 9 measured it: a shortlist of 200 scores the same as exact search on the answer key, for ~0.5 ms more.
  const settings = indexed ? [`set local hnsw.ef_search = ${EF_SEARCH}`, ...(o.tenant && s.tenant ? ['set local hnsw.iterative_scan = strict_order'] : [])] : [];
  return { text, params, settings, vector };
}

/** Meaning: compare the question's vector with every chunk's vector (cosine distance, <=>). */
export async function denseSearch(question: string, o: SearchOptions = {}): Promise<Hit[]> {
  const q = await denseQuery(question, o);
  const t = performance.now();
  const rows = (q.settings.length
    ? await sql.begin(async tx => { for (const line of q.settings) await tx.unsafe(line); return tx.unsafe(q.text, q.params); })
    : await sql.unsafe(q.text, q.params)) as Hit[];
  noteSearch('By meaning (pgvector, cosine)', q.text, q.settings, q.params, rows, t);
  return rows;
}

/** For the app's "behind the scenes": the SQL as sent, its values, and what came back. */
function noteSearch(how: string, text: string, settings: string[], params: unknown[], rows: Hit[], t: number) {
  const shown = params.map(p => (typeof p === 'string' && p.startsWith('[') && p.length > 200 ? `the question vector (${p.split(',').length.toLocaleString('en')} numbers)` : JSON.stringify(p)));
  record({ kind: 'search', title: 'Searched Postgres', how, sql: text, settings, params: shown, rows: rows.map(r => ({ title: r.title, heading: r.heading, score: Number(r.score) })), ms: since(t) });
}

/** Exact words: BM25 ranking from ParadeDB's pg_search (index created in chapter 10). `|||` means "any of these words". */
export async function keywordQuery(question: string, o: SearchOptions = {}) {
  const s = await schema();
  const { params, param } = builder(question);
  const where = ['(c.content ||| $1 or c.heading ||| $1)', ...filters(o, s, param)];
  const text = [
    `select ${columns(s)}, pdb.score(c.id) as score`,
    'from chunks c join documents d on d.id = c.document_id',
    `where ${where.join('\n  and ')}`,
    'order by score desc',
    `limit ${param(o.k ?? 5)}`,
  ].join('\n');
  return { text, params };
}

export async function keywordSearch(question: string, o: SearchOptions = {}): Promise<Hit[]> {
  if (!(await hasIndex('chunks_bm25'))) throw new Error('No BM25 index yet. Run chapter 10 step 03 first.');
  const q = await keywordQuery(question, o);
  const t = performance.now();
  const rows = (await sql.unsafe(q.text, q.params)) as Hit[];
  noteSearch('By exact words (BM25)', q.text, [], q.params, rows, t);
  return rows;
}

/** Reciprocal Rank Fusion: a chunk near the top of either list ends up near the top. */
export function rrf(lists: Hit[][], k = 60): Hit[] {
  const scores = new Map<number, { hit: Hit; score: number }>();
  for (const list of lists) list.forEach((hit, rank) => {
    const entry = scores.get(hit.id) ?? { hit, score: 0 };
    entry.score += 1 / (k + rank + 1);
    scores.set(hit.id, entry);
  });
  return [...scores.values()].sort((a, b) => b.score - a.score).map(e => ({ ...e.hit, score: e.score }));
}

export async function hybridSearch(question: string, o: SearchOptions & { candidates?: number } = {}): Promise<Hit[]> {
  const n = o.candidates ?? 50;
  const [dense, keyword] = await Promise.all([denseSearch(question, { ...o, k: n }), keywordSearch(question, { ...o, k: n })]);
  const merged = rrf([dense, keyword]).slice(0, o.k ?? 5);
  record({ kind: 'note', title: 'Merged both lists (RRF)', detail: `${dense.length} by meaning + ${keyword.length} by words → kept the top ${merged.length}. A chunk high in either list ends up high.`, ms: 0 });
  return merged;
}

/**
 * A reranker reads the question and one chunk *together* and answers: does this chunk answer it, yes or no?
 * Qwen3-Reranker is a small LLM trained for exactly that. Its score is how sure it is of "yes" (0 to 1).
 */
const RERANK_PROMPT = (question: string, chunk: string) => `<|im_start|>system
Judge whether the Document meets the requirements based on the Query and the Instruct provided. Note that the answer can only be "yes" or "no".<|im_end|>
<|im_start|>user
<Instruct>: Given a question from an employee, retrieve passages from company documents that answer it
<Query>: ${question}
<Document>: ${chunk}<|im_end|>
<|im_start|>assistant
<think>

</think>

`;

const RERANK_URL = () => `${process.env.RERANK_URL ?? 'http://localhost:8081'}/completion`;
const RERANK_OPTIONS = { n_predict: 1, n_probs: 20, temperature: 0, cache_prompt: true };

export async function relevance(question: string, chunk: string): Promise<number> {
  const res = await fetch(RERANK_URL(), {
    method: 'POST',
    body: JSON.stringify({ prompt: RERANK_PROMPT(question, chunk), ...RERANK_OPTIONS }),
  }).catch(() => null);
  if (!res?.ok) throw new Error(`The reranker is not answering${res ? ` (${res.status})` : ''}. Start it on the app's Setup page.`);
  const { completion_probabilities: [first] } = (await res.json()) as { completion_probabilities: { top_logprobs: { token: string; logprob: number }[] }[] };
  const p = (word: string) => first!.top_logprobs.filter(t => t.token.trim().toLowerCase() === word).reduce((sum, t) => sum + Math.exp(t.logprob), 0);
  const yes = p('yes'), no = p('no');
  return yes + no ? yes / (yes + no) : 0;
}

/** Score every candidate (8 at a time: the reranker server has 8 slots), keep the best. */
export async function rerank(question: string, hits: Hit[], top = 5): Promise<Hit[]> {
  const scored: Hit[] = [], t0 = performance.now();
  // Written down before the first call and filled in as each score comes back, so the app can show it live.
  const call = hits[0] ? record({
    kind: 'rerank', title: `Reranker reading ${hits.length} chunks`, model: 'Qwen3-Reranker', url: RERANK_URL(), options: RERANK_OPTIONS,
    prompt: RERANK_PROMPT(question, `${hits[0].heading}\n${hits[0].content}`), scores: [] as { heading: string; yes: number; ms: number }[], ms: 0,
  }) : null;
  for (let i = 0; i < hits.length; i += 8) {
    const batch = hits.slice(i, i + 8);
    const scores = await Promise.all(batch.map(async h => {
      const t = performance.now();
      const yes = await relevance(question, `${h.heading}\n${h.content}`);
      if (call) { call.scores.push({ heading: `${h.title} › ${h.heading}`, yes, ms: since(t) }); call.ms = since(t0); changed(call); }
      return yes;
    }));
    batch.forEach((h, j) => scored.push({ ...h, score: scores[j]! }));
  }
  if (call) { call.title = `Reranker read ${hits.length} chunks`; changed(call); }
  return scored.sort((a, b) => b.score - a.score).slice(0, top);
}

export const RERANK_CANDIDATES = 20;

/** One entry point for the app and the eval. */
export async function search(question: string, mode: Mode, o: SearchOptions & { candidates?: number } = {}): Promise<Hit[]> {
  if (mode === 'dense') return denseSearch(question, o);
  if (mode === 'keyword') return keywordSearch(question, o);
  if (mode === 'hybrid') return hybridSearch(question, o);
  // Chapter 10 measured it: 10 candidates already score as well as 50 on our answer key; 20 leaves a margin.
  const candidates = await hybridSearch(question, { ...o, k: o.candidates ?? RERANK_CANDIDATES });
  return rerank(question, candidates, o.k ?? 5);
}
