// Chapter 4 and 9: retrieval metrics (hit@1, recall@5, MRR), from real search results.
import { useState } from 'react';
import { Figure } from './kit.tsx';
import real from './real.json';

// ---------- 01 · hit@1, recall@5, MRR from where the right answer landed ----------
// Six of the real rows: two found first, two found second, two missed.
const SHOWN = [0, 1, 5, 6, 8, 9].map(i => real.ranks[i]!);

export function Metrics({ arg }: { arg?: string }) {
  const recallOnly = arg === 'recall'; // chapter 4: only recall@5 is taught yet
  const [ranks, setRanks] = useState<(number | null)[]>(SHOWN.map(r => r.rank));
  const n = ranks.length;
  const hit1 = ranks.filter(r => r === 0).length / n;
  const recall5 = ranks.filter(r => r !== null && r < 5).length / n;
  const mrr = ranks.reduce((s: number, r) => s + (r === null ? 0 : 1 / (r + 1)), 0) / n;
  const set = (i: number, r: number | null) => setRanks(ranks.map((x, j) => (j === i ? r : x)));
  return (
    <Figure
      caption={recallOnly
        ? <>Six real questions and where search put the right sentence. <b>Click a square</b> to move it.</>
        : <>The same six questions. <b>Click another square</b> and watch the three numbers move differently: recall@5 only changes when a chunk enters or leaves the top 5; hit@1 only when it becomes or stops being first; MRR with every step up or down.</>}>
      <div className="stats" style={{ marginBottom: 14 }}>
        <div><span>recall@5 · in the top 5?</span><b className="num">{recall5.toFixed(2)}</b></div>
        {!recallOnly && <div><span>hit@1 · first?</span><b className="num">{hit1.toFixed(2)}</b></div>}
        {!recallOnly && <div><span>MRR · how high, on average?</span><b className="num">{mrr.toFixed(2)}</b></div>}
        <button className="btn ghost xs" style={{ alignSelf: 'end' }} onClick={() => setRanks(SHOWN.map(r => r.rank))}>Reset</button>
      </div>
      <table style={{ width: '100%' }}>
        <thead><tr><th>Question</th>{[1, 2, 3, 4, 5].map(p => <th key={p} style={{ textAlign: 'center', width: 34 }}>{p}</th>)}<th style={{ width: 64 }}>missed</th></tr></thead>
        <tbody>{SHOWN.map((row, i) => (
          <tr key={row.q}>
            <td style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 300 }}>{row.q}</td>
            {[0, 1, 2, 3, 4].map(p => (
              <td key={p} style={{ textAlign: 'center', cursor: 'pointer' }} onClick={() => set(i, p)}>
                <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, border: '1px solid var(--border-strong)', background: ranks[i] === p ? 'var(--foreground)' : 'transparent' }} />
              </td>
            ))}
            <td style={{ textAlign: 'center', cursor: 'pointer' }} onClick={() => set(i, null)}>
              <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, border: '1px solid var(--border-strong)', background: ranks[i] === null || (ranks[i] ?? 0) >= 5 ? 'var(--foreground)' : 'transparent' }} />
            </td>
          </tr>
        ))}</tbody>
      </table>
    </Figure>
  );
}
