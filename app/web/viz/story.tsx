// A visual for an idea with no live service behind it: MMR (chapter 9).
import { useMemo, useState } from 'react';
import { Figure, Range } from './kit.tsx';

// ---------- Chapter 9 · MMR: relevant, and different from what's already picked ----------
function seeded(n: number) { let s = n; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const Q: [number, number] = [120, 130];
const DOTS = (() => {
  const r = seeded(5), out: { p: [number, number]; label: string }[] = [];
  for (let i = 0; i < 6; i++) out.push({ p: [205 + r() * 22, 112 + r() * 22], label: 'team page: “weekly meeting is…”' }); // near-copies, very relevant
  const others = ['all-hands schedule', 'meeting rooms', 'onboarding: first week', 'calendar etiquette', 'remote meetings', 'holiday calendar', 'canteen hours', 'parking rules'];
  others.forEach((label, i) => { const a = (i / others.length) * Math.PI * 2; const d = 95 + r() * 150; out.push({ p: [Q[0] + Math.cos(a) * d * 1.6, Q[1] + Math.sin(a) * d * 0.55], label }); });
  return out;
})();
const near = (a: [number, number], b: [number, number]) => 1 / (1 + Math.hypot(a[0] - b[0], a[1] - b[1]) / 60); // 0–1, like a similarity

export function Mmr() {
  const [lambda, setLambda] = useState(1);
  const picked = useMemo(() => {
    const out: number[] = [], left = DOTS.map((_, i) => i);
    while (out.length < 5) {
      let best = 0, bestScore = -Infinity;
      left.forEach((i, k) => {
        const rel = near(DOTS[i]!.p, Q), dup = out.length ? Math.max(...out.map(j => near(DOTS[i]!.p, DOTS[j]!.p))) : 0;
        const s = lambda * rel - (1 - lambda) * dup;
        if (s > bestScore) { bestScore = s; best = k; }
      });
      out.push(left.splice(best, 1)[0]!);
    }
    return out;
  }, [lambda]);
  const rel = picked.reduce((s, i) => s + near(DOTS[i]!.p, Q), 0) / 5;
  const copies = picked.filter(i => i < 6).length;
  return (
    <Figure
      controls={<Range label="λ (1 = relevance only)" value={lambda} min={0} max={1} step={0.05} onChange={setLambda} show={v => v.toFixed(2)} />}
      caption={<>“When are team meetings?” At <b>λ = 1</b> the top 5 are all copies. Lower it, and copies are pushed out. Now: <b>{copies}</b> of 5 are copies. Too low, and parking gets in.</>}>
      <svg viewBox="0 0 600 260">
        {DOTS.map((d, i) => {
          const on = picked.includes(i);
          return <g key={i}>
            <circle cx={d.p[0]} cy={d.p[1]} r={on ? 6 : 4} fill={on ? 'var(--foreground)' : 'var(--border-strong)'} />
            {on && <text x={d.p[0] + 9} y={d.p[1] + (i < 6 ? (i - 2.5) * 11 : 4)} fontSize={10} fill="var(--muted-foreground)">{picked.indexOf(i) + 1}. {d.label}</text>}
          </g>;
        })}
        <circle cx={Q[0]} cy={Q[1]} r={7} fill="var(--background)" stroke="var(--foreground)" strokeWidth={2.5} />
      </svg>
    </Figure>
  );
}
