// IVFFlat, the other index
// Build an IVFFlat index instead (inside a transaction we roll back), and try probing 1 to 20 of its lists.
// @manual Builds an index (rolled back at the end); takes a minute.
import { embedQuery } from '../../lib/ai.ts';
import { fmt, stats } from '../../lib/bench.ts';
import { sql, toVector } from '../../lib/db.ts';
import { loadQuestions } from '../../lib/eval.ts';

const vectors = await Promise.all((await loadQuestions()).map(q => embedQuery(q.q).then(toVector)));
const exact = await Promise.all(vectors.map(async v => (await sql`select id from chunks order by embedding <=> ${v}::vector limit 10`).map((r: { id: number }) => r.id)));
const [{ n }] = await sql`select count(*)::int as n from chunks`;
const lists = Math.max(20, Math.round(n / 1000)); // pgvector's advice: rows / 1000 lists (up to 1M rows); at least 20 here so the dial means something

try {
  await sql.begin(async tx => {
    await tx`drop index if exists chunks_hnsw`; // only inside this transaction: rolled back at the end
    const t = performance.now();
    await tx.unsafe(`create index chunks_ivf on chunks using ivfflat ((embedding::halfvec(2560)) halfvec_cosine_ops) with (lists = ${lists})`);
    console.log(`Built IVFFlat with ${lists} lists in ${fmt(performance.now() - t)}.\n\nprobes   recall vs. exact   p50`);
    for (const probes of [1, 2, 5, 10, 20].filter(p => p <= lists)) {
      await tx.unsafe(`set local ivfflat.probes = ${probes}`);
      await tx`set local enable_seqscan = off`; // with a small table Postgres may skip the index; we want to measure it
      const ms: number[] = [];
      let overlap = 0;
      for (const [i, v] of vectors.entries()) {
        const t0 = performance.now();
        const ids = (await tx`select id from chunks order by embedding::halfvec(2560) <=> ${v}::halfvec(2560) limit 10`).map((r: { id: number }) => r.id);
        ms.push(performance.now() - t0);
        overlap += ids.filter((id: number) => exact[i]!.includes(id)).length / 10;
      }
      console.log(`${String(probes).padStart(6)}   ${(overlap / vectors.length).toFixed(3).padStart(16)}   ${fmt(stats(ms).p50)}`);
    }
    throw new Error('rollback');
  });
} catch (e) { if ((e as Error).message !== 'rollback') throw e; }
console.log('\nRolled back: the HNSW index is still there. IVFFlat is quicker to build and smaller; HNSW is more accurate at the same speed.');
process.exit(0);
