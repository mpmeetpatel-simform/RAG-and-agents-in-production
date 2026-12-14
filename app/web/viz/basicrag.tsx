// Chapter 3: basic RAG as pictures. Files → chunks → dots on a meaning map → the question's nearest dots → prompt → answer.
// Offline: Simform's real files (data/corpus.ts), the real chunker (lib/chunk.ts) and the real prompt rules (lib/prompt.ts).
// Dots come from a stand-in embedding model with readable rules (toyembed.ts); the map draws its 32 numbers in 2-D.
// Nearest = highest cosine on all 32 numbers, computed. The model's answers are illustrations.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SIMFORM, type Doc } from '../../../data/corpus.ts';
import { byHeadings, fixedSize, tokens, type Chunk } from '../../../lib/chunk.ts';
import type { Parsed } from '../../../lib/parse.ts';
import { buildPrompt, SYSTEM } from '../../../lib/prompt.ts';
import { seeded } from '../../../lib/tiny.ts';
import { Kind, Range, Seg, Walk } from './kit.tsx';
import { cos, MEANINGS, toyCounts, toyEmbed } from './toyembed.ts';

function useEvery(on: boolean, ms: number, tick: () => void) {
  const f = useRef(tick); f.current = tick;
  useEffect(() => { if (!on) return; const id = setInterval(() => f.current(), ms); return () => clearInterval(id); }, [on, ms]);
}
const Bubble = ({ children, dark }: { children: ReactNode; dark?: boolean }) =>
  <div className="doc" style={{ fontSize: 13.5, padding: '7px 12px', justifySelf: 'start', ...(dark ? { background: 'var(--foreground)', color: 'var(--background)' } : {}) }}>{children}</div>;
const SIM = <><Kind k="simulated" />dots from a stand-in embedding model (32 numbers; the real one has 2,560). Nearest = highest cosine, computed.</>;

// ---------------------------------------------------------------- Simform's files and chunks
const file = (name: string) => SIMFORM.find(d => d.path === `simform/${name}`)!;
/** What a reader returns for a file: text blocks with headings. (lib/parse.ts does this from the real PDF, Word… file.) */
function read(d: Doc): Parsed {
  if (d.rows) { const [head, ...body] = d.rows; return { path: d.path, title: d.title, blocks: body.map(r => ({ text: head!.map((h, i) => `${h}: ${r[i] ?? ''}`).join(' | '), heading: [d.title] })) }; }
  const blocks: Parsed['blocks'] = []; let section = '';
  for (const line of d.md!.split('\n').map(l => l.trim()).filter(Boolean)) {
    if (line.startsWith('# ')) continue;
    if (line.startsWith('## ')) { section = line.slice(3); continue; }
    blocks.push({ text: line.replace(/^- /, ''), heading: section ? [d.title, section] : [d.title] });
  }
  return { path: d.path, title: d.title, blocks };
}
const HANDBOOK = file('employee-handbook-2026.pdf'), LEAVE = file('leave-policy.docx'), IT = file('it-helpdesk-guide.html'), BENEFITS = file('benefits-overview.xlsx'), OVERTIME = file('overtime-policy.pdf');
/** A chunk's section name; for error-code pages, with the code in front (“E-4417 · Still not working?”). */
const short = (h: string) => { const p = h.split(' › '); return p[0]!.startsWith('E-') && p.length > 1 ? `${p[0]!.split(':')[0]} · ${p.at(-1)}` : p.at(-1)!; };
/** File and section, for lists: “Handbook › Annual leave”, “Remote Work › How often”. */
const where = (h: string) => { const p = h.split(' › '); if (p[0]!.startsWith('E-')) return short(h); const doc = p[0]!.replace(/^Simform |Employee | 2026| Policy/g, ''); return p.length > 1 ? `${doc} › ${p.at(-1)}` : doc; };

type Row = Chunk & { id: number; file: number; vec: number[] };
const ROWS: Row[] = SIMFORM.flatMap((d, f) => byHeadings(read(d)).map(c => ({ ...c, file: f }))).map((c, i) => ({ ...c, id: i, vec: toyEmbed(`${c.heading}\n${c.text}`) }));
type Hit = { r: Row; s: number };
const search = (q: string) => { const qv = toyEmbed(q); return { qv, hits: ROWS.map(r => ({ r, s: cos(qv, r.vec) })).sort((a, b) => b.s - a.s) as Hit[] }; };
const QUESTION = 'How many vacation days do I get?';
const MAIN = search(QUESTION), TOP5 = MAIN.hits.slice(0, 5);
const LEAVE_ROW = ROWS.find(r => r.file === 0 && short(r.heading) === 'Annual leave')!;

// ---------------------------------------------------------------- the meaning map: each vector drawn as a dot in 2-D
// Each meaning slot gets a spot on the map (related ideas near each other). A dot sits at the average of its slots' spots,
// weighted by how strongly it has each. A drawing of 32 numbers in 2 can't be exact; "nearest" is always computed on all 32.
const SPOT: Record<string, [number, number, string?]> = {
  'time off': [0.16, 0.2, 'Leave'], 'how much': [0.3, 0.08], parents: [0.06, 0.4, 'Parents'], sick: [0.17, 0.52, 'Sick'],
  hours: [0.42, 0.2, 'Hours'], remote: [0.56, 0.08, 'Remote'], pay: [0.45, 0.42, 'Pay'], costs: [0.62, 0.36, 'Expenses'],
  benefits: [0.33, 0.6, 'Benefits'], travel: [0.78, 0.5, 'Travel'], computers: [0.86, 0.16, 'IT'], parking: [0.9, 0.82, 'Parking'],
  food: [0.66, 0.93, 'Canteen'], career: [0.14, 0.82, 'Career'], rules: [0.36, 0.93, 'Conduct'], data: [0.68, 0.18],
  people: [0.3, 0.36], company: [0.54, 0.72, 'Company'], meetings: [0.76, 0.7, 'Meetings'], animals: [0.97, 0.97],
};
function spot(v: number[], seed: number): [number, number] {
  let x = 0, y = 0, w = 0;
  MEANINGS.forEach(([name], i) => { const s = SPOT[name]!, k = v[i]! ** 4; x += s[0] * k; y += s[1] * k; w += k; });
  const r = seeded(seed + 1), j = () => (r() - 0.5) * 0.075;
  return w ? [x / w + j(), y / w + j()] : [0.5 + j(), 0.5 + j()];
}
const SPOTS = ROWS.map(r => spot(r.vec, r.id));

/** The map on its own: all chunks as dots, some lit, the question as a star with lines to the lit ones. */
function DotMap({ lit = [], star, labels = true }: { lit?: Hit[]; star?: number[]; labels?: boolean }) {
  const W = 420, H = 300, P = 18, at = ([x, y]: [number, number]) => [P + x * (W - 2 * P), P + y * (H - 2 * P)] as const;
  const litIds = new Set(lit.map(h => h.r.id)), sp = star && at(spot(star, 999));
  return <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block', userSelect: 'none' }}>
    <rect x={0.5} y={0.5} width={W - 1} height={H - 1} rx={10} fill="none" stroke="var(--border)" />
    {labels && Object.values(SPOT).filter(s => s[2]).map(s => { const [x, y] = at([s[0], s[1]]); return <text key={s[2]} x={x} y={y - 12} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">{s[2]}</text>; })}
    {ROWS.map((r, i) => { const [x, y] = at(SPOTS[i]!), on = litIds.has(r.id); return <circle key={r.id} cx={x} cy={y} r={on ? 5.5 : 3} fill="var(--foreground)" opacity={on ? 1 : 0.28}><title>{r.heading}</title></circle>; })}
    {sp && lit.map(h => { const [x, y] = at(SPOTS[h.r.id]!); return <line key={h.r.id} x1={sp[0]} y1={sp[1]} x2={x} y2={y} stroke="var(--foreground)" strokeWidth={1.2} strokeDasharray="3 2" />; })}
    {sp && <text x={sp[0]} y={sp[1] + 6} textAnchor="middle" fontSize={20} fill="var(--foreground)" stroke="var(--background)" strokeWidth={3} paintOrder="stroke">★</text>}
  </svg>;
}

// ================================================================ The whole flow, as one moving picture
const EXT: Record<string, string> = { pdf: 'PDF', docx: 'DOC', html: 'WEB', xlsx: 'XLS', csv: 'CSV', md: 'MD', txt: 'TXT' };
const FILE_AT = (f: number) => [20 + (f % 12) * 31, 46 + Math.floor(f / 12) * 36] as const;   // icon top-left, 22×28
const GRID_AT = (i: number) => [20 + (i % 23) * 16, 252 + Math.floor(i / 23) * 12] as const;
const MX = 450, MY = 40, MW = 330, MH = 310;
const MAP_AT = (i: number) => [MX + SPOTS[i]![0] * MW, MY + SPOTS[i]![1] * MH] as const;
const STRIP_Y = (j: number) => 156 + j * 24;
const ANSWER = 'Full-time staff get 25 days of annual leave a year [1].';
const ANSWER_TOKENS = ANSWER.match(/\s*\[\d\]\.?|\s*[^\s[]+/g)!;
const STEPS = ['Files', 'Read', 'Cut', 'Embed', 'Ask', 'Embed', 'Nearest', 'Prompt', 'Answer'];

export function RagFlow() {
  const [at, setAt] = useState(0);
  const [k, setK] = useState(0);
  useEffect(() => setK(0), [at]);
  useEvery(at === 8 && k < ANSWER_TOKENS.length, 120, () => setK(x => x + 1));
  const say = [
    <>Simform has <b>60 files</b>.</>,
    <><b>Read</b> each one: keep the text, drop the junk.</>,
    <><b>Cut</b> them into <b>{ROWS.length} chunks</b> (small pieces), one per section.</>,
    <><b>Embed</b> each chunk (turn it into a vector): it becomes a <b>dot</b>. Same meaning, same place.</>,
    <>Later, <b>Leo asks</b>.</>,
    <><b>Embed</b> the question too. It lands by <b>Leave</b>.</>,
    <>Take the <b>5 nearest</b> dots.</>,
    <>Paste them into the <b>prompt</b>, numbered.</>,
    <>The LLM <b>answers</b> and cites <b>[1]</b>.</>,
  ];
  const phaseA = at <= 3, star = spot(MAIN.qv, 999), sx = MX + star[0] * MW, sy = MY + star[1] * MH;
  const top = new Map(TOP5.map((h, j) => [h.r.id, j]));
  const show = (on: boolean, delay = 0) => ({ opacity: on ? 1 : 0, transition: `opacity .5s ${on ? delay : 0}ms` });
  const label = (x: number, y: number, t: string, on: boolean) => <text x={x} y={y} fontSize={11} fill="var(--muted-foreground)" style={show(on)}>{t}</text>;
  return (
    <Walk say={say} at={at} onAt={setAt}
      kinds={at <= 2 ? <><Kind k="computed" />Simform's real files, cut by the course's own chunker.</> : at === 8 ? <><Kind k="illustration" />the answer. Playground → 4 asks the real model.</> : SIM}>
      <div style={{ display: 'flex', gap: 4, marginBottom: 6, flexWrap: 'wrap' }}>
        {STEPS.map((s, i) => <span key={i} className={`tok ${i === at ? 'on' : ''}`} style={{ fontSize: 11, padding: '1px 7px', opacity: i > at ? 0.35 : 1 }}>{s}</span>)}
        <span className="muted" style={{ fontSize: 11, alignSelf: 'center', marginLeft: 6 }}>{at <= 3 ? 'once, ahead of time' : 'every question, while Leo waits'}</span>
      </div>
      <svg viewBox="0 0 800 372" style={{ width: '100%', display: 'block', userSelect: 'none' }}>
        {/* left, phase A: files, then chunks */}
        {label(20, 34, 'FILES', phaseA)}
        {label(20, 242, 'CHUNKS', phaseA && at >= 2)}
        {SIMFORM.map((d, f) => { const [x, y] = FILE_AT(f), hb = f === 0; return <g key={d.path} style={show(at <= 3)} transform={`translate(${x} ${y})`}>
          <path d="M0 2 Q0 0 2 0 H15 L22 7 V26 Q22 28 20 28 H2 Q0 28 0 26 Z" fill={hb && at <= 2 ? 'var(--foreground)' : 'var(--background)'} stroke="var(--foreground)" strokeWidth={1} opacity={at >= 2 && !hb ? 0.45 : 1} />
          {at >= 1 ? [9, 14, 19].map(ly => <line key={ly} x1={4} x2={ly === 19 ? 13 : 18} y1={ly} y2={ly} stroke={hb && at <= 2 ? 'var(--background)' : 'var(--foreground)'} strokeWidth={1.4} />)
            : <text x={11} y={20} textAnchor="middle" fontSize={6.5} fontWeight={700} fill={hb ? 'var(--background)' : 'var(--foreground)'}>{EXT[d.path.split('.').pop()!]}</text>}
          <title>{d.path.replace('simform/', '')}</title></g>; })}
        {/* right: the meaning map */}
        <g style={show(at >= 3)}>
          <text x={MX - 10} y={24} fontSize={11} fill="var(--muted-foreground)">MEANING MAP · {ROWS.length} chunks as dots</text>
          <rect x={MX - 14} y={MY - 14} width={MW + 28} height={MH + 22} rx={12} fill="none" stroke="var(--border)" />
          {Object.values(SPOT).filter(s => s[2]).map(s => <text key={s[2]} x={MX + s[0] * MW} y={MY + s[1] * MH - 11} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">{s[2]}</text>)}
        </g>
        {/* left, phase B: question, prompt, answer */}
        {label(20, 34, 'LEO ASKS', at >= 4)}
        <g style={show(at >= 4)}>
          <rect x={20} y={44} width={370} height={34} rx={17} fill="var(--foreground)" />
          <text x={36} y={66} fontSize={13.5} fill="var(--background)">{QUESTION}</text>
        </g>
        {label(20, 106, 'PROMPT', at >= 7)}
        <g style={show(at >= 7, 500)}>
          <rect x={20} y={114} width={370} height={196} rx={10} fill="var(--background)" stroke="var(--foreground)" />
          <rect x={28} y={122} width={354} height={24} rx={5} fill="var(--muted)" />
          <text x={38} y={138} fontSize={11.5} fill="var(--foreground)"><tspan fontWeight={700}>Rules</tspan>  only use the sources · cite [n] · else “I don't know”</text>
          {TOP5.map((h, j) => <g key={h.r.id}>
            <rect x={28} y={STRIP_Y(j)} width={354} height={20} rx={5} fill="none" stroke={at === 8 && j === 0 && k >= ANSWER_TOKENS.length ? 'var(--foreground)' : 'var(--border-strong)'} strokeWidth={at === 8 && j === 0 && k >= ANSWER_TOKENS.length ? 2 : 1} />
            <text x={48} y={STRIP_Y(j) + 14} fontSize={11.5} fill="var(--foreground)"><tspan fontWeight={700}>[{j + 1}]</tspan> {where(h.r.heading)}<tspan fill="var(--muted-foreground)">  · {h.s.toFixed(2)}</tspan></text>
          </g>)}
          <rect x={28} y={280} width={354} height={22} rx={5} fill="var(--muted)" />
          <text x={38} y={295} fontSize={11.5} fill="var(--foreground)"><tspan fontWeight={700}>Question</tspan>  {QUESTION}</text>
        </g>
        <g style={show(at >= 8)}>
          <rect x={20} y={322} width={370} height={40} rx={10} fill="var(--foreground)" />
          <text x={34} y={347} fontSize={13} fill="var(--background)">{ANSWER_TOKENS.slice(0, k).join('')}{k < ANSWER_TOKENS.length ? '▍' : ''}</text>
        </g>
        {/* lines from the question to its 5 nearest */}
        {at === 6 && TOP5.map(h => { const [x, y] = MAP_AT(h.r.id); return <line key={h.r.id} className="rise" x1={sx} y1={sy} x2={x} y2={y} stroke="var(--foreground)" strokeWidth={1.3} strokeDasharray="3 2" />; })}
        {/* every chunk: born at its file, lined up as a block, flown to its dot, maybe into the prompt */}
        {ROWS.map((r, i) => {
          const j = top.get(r.id), inPrompt = at >= 7 && j != null, lit = at >= 6 && j != null;
          const [fx, fy] = FILE_AT(r.file), [gx, gy] = GRID_AT(i), [mx, my] = MAP_AT(i);
          const [x, y] = at <= 1 ? [fx + 11, fy + 14] : at === 2 ? [gx + 6, gy + 4] : inPrompt ? [38, STRIP_Y(j) + 10] : [mx, my];
          const w = at === 2 ? 12 : lit ? 10 : 6.5, h = at === 2 ? 8 : lit ? 10 : 6.5;
          const op = at <= 1 ? 0 : at === 2 ? (r.file === 0 ? 1 : 0.55) : lit ? 1 : at >= 6 ? 0.22 : r === LEAVE_ROW && at <= 5 ? 1 : 0.5;
          return <rect key={r.id} width={w} height={h} rx={at === 2 ? 2 : w / 2} fill="var(--foreground)"
            style={{ transform: `translate(${x - w / 2}px, ${y - h / 2}px)`, opacity: op, transition: `transform .9s cubic-bezier(.4,0,.2,1) ${at === 2 || at === 3 ? i * 3 : 0}ms, opacity .5s, width .4s, height .4s` }}>
            <title>{r.heading}</title></rect>;
        })}
        {/* the "Annual leave" dot, named */}
        {(() => { const [x, y] = MAP_AT(LEAVE_ROW.id); return <text x={x - 8} y={y + 22} textAnchor="end" fontSize={11.5} fontWeight={600} fill="var(--foreground)" style={show(at === 3 || at === 5 || at === 6)} stroke="var(--background)" strokeWidth={3} paintOrder="stroke">Annual leave</text>; })()}
        {/* the question: born in the bubble, flown onto the map as a star */}
        <text x={0} y={0} textAnchor="middle" fontSize={22} fill="var(--foreground)" stroke="var(--background)" strokeWidth={3} paintOrder="stroke"
          style={{ transform: at >= 5 ? `translate(${sx}px, ${sy + 7}px)` : 'translate(370px, 68px)', opacity: at >= 5 && at <= 6 ? 1 : 0, transition: 'transform 1s cubic-bezier(.4,0,.2,1), opacity .5s' }}>★</text>
      </svg>
    </Walk>
  );
}

// ================================================================ ① Read: every file becomes clean text, with headings
type Mock = { kind: string; file: string; doc: Doc };
const MOCKS: Mock[] = [
  { kind: 'Word', file: 'leave-policy.docx', doc: LEAVE },
  { kind: 'PDF', file: 'employee-handbook-2026.pdf', doc: HANDBOOK },
  { kind: 'Web page', file: 'it-helpdesk-guide.html', doc: IT },
  { kind: 'Spreadsheet', file: 'benefits-overview.xlsx', doc: BENEFITS },
  { kind: 'Scanned PDF', file: 'overtime-policy.pdf', doc: OVERTIME },
];
const Junk = ({ children }: { children: ReactNode }) => <div className="mono" style={{ fontSize: 10.5, padding: '3px 6px', border: '1px dashed var(--border-strong)', borderRadius: 4, textDecoration: 'line-through', opacity: 0.55 }}>{children}</div>;

function Looks({ m }: { m: Mock }) {
  const p = read(m.doc), secs = [...new Set(p.blocks.map(b => b.heading.at(-1)!))].slice(0, 3);
  const bodyOf = (h: string) => p.blocks.find(b => b.heading.at(-1) === h)!.text;
  const page = (inner: ReactNode) => <div style={{ display: 'grid', gap: 6, padding: 12, borderRadius: 6, background: 'var(--background)', border: '1px solid var(--border-strong)', fontSize: 11.5 }}>{inner}</div>;
  if (m.kind === 'Spreadsheet') return <table style={{ fontSize: 11.5 }}><tbody>{m.doc.rows!.slice(0, 5).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ fontWeight: i ? 400 : 700, border: '1px solid var(--border)', padding: '3px 6px' }}>{c}</td>)}</tr>)}</tbody></table>;
  if (m.kind === 'Web page') return page(<>
    <Junk>Cookies? [Accept all] [Settings]</Junk>
    <Junk>Home | HR | IT | News | People</Junk>
    <b style={{ fontSize: 14 }}>{m.doc.title}</b>
    {secs.map(h => <div key={h}><b>{h}</b><div className="muted">{bodyOf(h).slice(0, 60)}…</div></div>)}
    <Junk>© 2026 Simform · Intranet</Junk>
  </>);
  if (m.kind === 'Scanned PDF') return page(<div style={{ filter: 'blur(0.6px)', transform: 'rotate(-1.2deg)', display: 'grid', gap: 6 }}>
    <b style={{ fontSize: 14 }}>{m.doc.title.replace(' (signed copy)', '')}</b>
    {secs.map(h => <div key={h}><b>{h}</b><div className="muted">{bodyOf(h).slice(0, 55)}…</div></div>)}
    <i style={{ fontFamily: 'cursive', fontSize: 15, justifySelf: 'end' }}>signed</i>
  </div>);
  return page(<>
    {m.kind === 'PDF' && <Junk>Simform · {m.doc.title}</Junk>}
    <b style={{ fontSize: 15 }}>{m.doc.title}</b>
    {secs.map(h => <div key={h}><b style={{ fontSize: 12.5 }}>{h}</b><div className="muted">{bodyOf(h).slice(0, 60)}…</div></div>)}
    {m.kind === 'PDF' && <Junk>Page 1 of 2</Junk>}
  </>);
}

export function ReadFiles() {
  const [at, setAt] = useState(0);
  const [ocr, setOcr] = useState(false);
  useEffect(() => setOcr(false), [at]);
  const m = MOCKS[at]!, p = read(m.doc);
  const say = [
    <><b>Word:</b> keep the text <b>and its headings</b>.</>,
    <><b>PDF:</b> drop the header and page footer.</>,
    <><b>Web page:</b> keep only the article.</>,
    <><b>Spreadsheet:</b> each row, with its column names.</>,
    <><b>Scanned PDF:</b> just a picture. No text until <b>OCR</b> (software that reads letters in a picture).</>,
  ];
  const blocks = m.kind === 'Scanned PDF' && !ocr ? [] : p.blocks.slice(0, 4);
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at === 4 && <Seg value={ocr ? 'ocr' : 'plain'} onChange={v => setOcr(v === 'ocr')} options={[['plain', 'Plain reader'], ['ocr', 'With OCR']]} />}
      kinds={<><Kind k="computed" />Simform's real file content, read the way lib/parse.ts does.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 28px 1.1fr', gap: 10, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 6 }}><span className="tag" style={{ justifySelf: 'start' }}>{m.kind}</span><Looks m={m} /></div>
        <div style={{ alignSelf: 'center', fontSize: 22, textAlign: 'center' }}>→</div>
        <div style={{ display: 'grid', gap: 7 }}>
          <span className="tag" style={{ justifySelf: 'start' }}>clean text + heading</span>
          {blocks.length === 0 ? <Bubble>(empty)</Bubble> : blocks.map((b, i) => (
            <div key={i} className="rise" style={{ display: 'grid', gap: 2, fontSize: 12, animationDelay: `${i * 60}ms` }}>
              <span className="mono" style={{ fontSize: 10.5, fontWeight: 600 }}>{short(b.heading.join(' › '))}</span>
              <span className="muted">{b.text.length > 80 ? `${b.text.slice(0, 78)}…` : b.text}</span>
            </div>))}
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ ② Cut: why, and where
const SECTIONS = (() => {
  const out: { name: string; words: number }[] = [];
  for (const b of read(HANDBOOK).blocks) { const n = b.heading[1] ?? b.heading[0]!, w = b.text.split(/\s+/).length, last = out.at(-1); if (last?.name === n) last.words += w; else out.push({ name: n, words: w }); }
  return out;
})();
const WHOLE = toyEmbed(read(HANDBOOK).blocks.map(b => b.text).join('\n'));

function Page({ cuts, glow }: { cuts: number[]; glow: string }) {
  // Lay the handbook out as a page: a heading bar per section, then grey lines for its words.
  const r = seeded(4); let y = 14;
  const parts = SECTIONS.map(s => { const lines = Math.max(1, Math.round(s.words / 16)), top = y, body = y + 11; y = body + lines * 6 + 7; return { ...s, top, body, lines, end: y - 7 }; });
  const yOf = (word: number) => { let acc = 0; for (const p of parts) { if (word <= acc + p.words) return p.body + ((word - acc) / p.words) * p.lines * 6; acc += p.words; } return y; };
  return <svg viewBox={`0 0 300 ${y + 6}`} style={{ width: '100%', maxWidth: 300, display: 'block' }}>
    <rect x={8} y={4} width={284} height={y - 2} rx={6} fill="var(--background)" stroke="var(--border-strong)" />
    {parts.map(p => <g key={p.name}>
      {p.name === glow && <rect x={12} y={p.top - 3} width={276} height={p.end - p.top + 5} rx={4} fill="var(--tint)" />}
      <rect x={20} y={p.top} width={Math.min(180, p.name.length * 5.4)} height={7} rx={2} fill="var(--foreground)" />
      {Array.from({ length: p.lines }, (_, i) => <rect key={i} x={20} y={p.body + i * 6} width={i === p.lines - 1 ? 60 + r() * 120 : 230 + r() * 30} height={3} rx={1.5} fill="var(--foreground)" opacity={0.3} />)}
      {p.name === glow && <text x={284} y={p.top + 7} textAnchor="end" fontSize={8.5} fontWeight={700} fill="var(--foreground)">{p.name}</text>}
    </g>)}
    {cuts.map((w, i) => { const cy = w < 0 ? parts[-w]!.top - 4 : yOf(w); return <g key={i} className="rise" style={{ animationDelay: `${i * 70}ms` }}>
      <line x1={4} x2={296} y1={cy} y2={cy} stroke="var(--foreground)" strokeWidth={1.6} strokeDasharray="5 3" />
      <text x={0} y={cy + 3.5} fontSize={10} fill="var(--foreground)">✂</text></g>; })}
  </svg>;
}

export function CutPage() {
  const [at, setAt] = useState(0);
  const fixed = useMemo(() => fixedSize(read(HANDBOOK), 120, 0), []);
  const fixedCuts = fixed.slice(0, -1).reduce<number[]>((acc, c) => [...acc, (acc.at(-1) ?? 0) + c.text.split(/\s+/).length], []);
  const headingCuts = SECTIONS.slice(1).map((_, i) => -(i + 1));
  const say = [
    <><b>Why cut?</b> One vector for 10 topics is a blur. One topic matches much better.</>,
    <><b>Fixed size</b> cuts every ~90 words: right through <b>Annual leave</b>.</>,
    <><b>By heading</b>: cut where the author did. One topic per chunk. <b>We use this.</b></>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt} kinds={at === 0 ? SIM : <><Kind k="computed" />Simform's real handbook, cut by lib/chunk.ts.</>}>
      {at === 0 ? <div style={{ display: 'grid', gap: 16 }}>
          <Bubble dark>{QUESTION}</Bubble>
          {([['The whole handbook', SECTIONS.map(x => x.name), WHOLE], ['One chunk', ['Annual leave'], LEAVE_ROW.vec]] as const).map(([name, topics, v]) => (
            <div key={name} style={{ display: 'grid', gridTemplateColumns: '150px minmax(0, 1fr) 180px 40px', gap: 14, alignItems: 'center' }}>
              <b style={{ fontSize: 13.5 }}>{name}</b>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>{topics.map(t => <span key={t} className={`tok ${t === 'Annual leave' ? 'on' : ''}`} style={{ fontSize: 10.5, padding: '0 6px' }}>{t}</span>)}</div>
              <div className="bar" style={{ height: 12 }}><i style={{ width: `${cos(MAIN.qv, v) * 100}%` }} /></div>
              <b className="mono" style={{ fontSize: 15 }}>{cos(MAIN.qv, v).toFixed(2)}</b>
            </div>))}
        </div>
        : <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 24, alignItems: 'center' }}>
          <Page cuts={at === 1 ? fixedCuts : headingCuts} glow="Annual leave" />
          <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
            <span style={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>{at === 1 ? fixed.length : SECTIONS.length}</span>
            <span className="muted">chunks</span>
            <span style={{ fontSize: 14, marginTop: 10 }}>{at === 1 ? '✗ Annual leave is split in two' : '✓ Annual leave is one chunk'}</span>
          </div>
        </div>}
    </Walk>
  );
}

// ================================================================ ③ Find: the question's nearest dots
const QS: [string, string, string][] = [
  ['vacation', 'vacation days', QUESTION],
  ['doctor', 'doctor’s note', "When do I need a doctor's note?"],
  ['parental', 'parental leave', 'How many weeks of parental leave do I get?'],
  ['car', 'electric car', 'Can I park my electric car?'],
  ['code', 'error E-4471', 'How do I fix error E-4471?'],
];
const FIX = 'E-4471: VPN certificate expired › How to fix it';

export function FindNearest() {
  const [q, setQ] = useState('vacation');
  const question = QS.find(x => x[0] === q)![2], { qv, hits } = useMemo(() => search(question), [question]);
  const rightAt = hits.findIndex(h => h.r.heading === FIX);
  return (
    <Walk say={[<>The question becomes a <b>★</b>. The <b>5 nearest dots</b> go to the LLM. Try each question.</>]} at={0} onAt={() => {}}
      controls={<Seg value={q} onChange={setQ} options={QS.map(([v, l]) => [v, l] as [string, string])} />} kinds={SIM}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 16, alignItems: 'center' }}>
        <DotMap lit={hits.slice(0, 5)} star={qv} />
        <div style={{ display: 'grid', gap: 8 }}>
          <Bubble dark>{question}</Bubble>
          {hits.slice(0, 5).map(({ r, s }, i) => <div key={r.id} className="rise" style={{ display: 'grid', gridTemplateColumns: '16px minmax(0, 1fr) 60px 32px', gap: 8, alignItems: 'center', fontSize: 12.5, animationDelay: `${i * 50}ms` }}>
            <span className="mono">{i + 1}</span><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: i ? 400 : 600 }} title={r.text}>{where(r.heading)}</span>
            <div className="bar"><i style={{ width: `${s * 100}%` }} /></div><span className="mono">{s.toFixed(2)}</span></div>)}
          {q === 'code' && <span style={{ fontSize: 12.5 }}>✗ The fix is <b>#{rightAt + 1}</b>. Error codes all look alike to meaning. Chapter 8 fixes this.</span>}
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ Why cosine: chunks come in every length
// The stand-in model's raw counts, before it scales them to length 1: a longer chunk gets a longer arrow.
// Each measure ranks all chunks for Leo's question; the slider makes one page longer (its counts × k, same direction).
const LEO = 'How many vacation days do I get?', LEO_V = toyCounts(LEO);
const RAW = ROWS.map(r => toyCounts(`${r.heading}\n${r.text}`));
const HOLIDAYS = ROWS.find(r => r.heading.startsWith('Public Holidays'))!;
const dotOf = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
type Measure = { name: string; score: (q: number[], v: number[]) => number; high: boolean; fmt: (n: number) => string };
const MEASURES: Measure[] = [
  { name: 'Distance', score: (q, v) => Math.hypot(...v.map((x, i) => x - q[i]!)), high: false, fmt: n => n.toFixed(2) },
  { name: 'Dot product', score: dotOf, high: true, fmt: n => n.toFixed(1) },
  { name: 'Cosine', score: (q, v) => dotOf(q, v) / (Math.hypot(...q) * Math.hypot(...v) || 1), high: true, fmt: n => n.toFixed(2) },
];

export function WhyCosine() {
  const [at, setAt] = useState(0), [k, setK] = useState(1);
  const vecs = RAW.map((v, i) => (ROWS[i]!.id === HOLIDAYS.id ? v.map(x => x * k) : v));
  const len = (r: Row) => Math.round(r.text.length * (r.id === HOLIDAYS.id ? k : 1));
  const say = [
    <><b>Distance</b> asks whose numbers are nearest. Short chunks have small numbers, so the <b>shortest</b> chunks win, not the leave page.</>,
    <><b>Dot product</b> adds up the overlap, so <b>longer means bigger</b>. Make the holidays page longer: a list of dates beats the leave page.</>,
    <><b>Cosine</b> looks only at the <b>direction</b>: what a chunk is about, not how long it is. Annual leave wins at any length.</>,
    <>This picture uses <b>raw</b> counts. The real embedding model gives every vector <b>length 1</b>, and then all three pick the same chunks. Cosine is right <b>either way</b>, so SimAI uses it.</>,
  ];
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={<Range label="How long is the Public Holidays page?" value={k} min={1} max={3} step={0.5} onChange={setK} show={v => `×${v} · ${len(HOLIDAYS)} characters`} />}
      kinds={<><Kind k="simulated" />the stand-in embedding model's raw counts, before scaling to length 1, so a longer chunk gets bigger numbers. <Kind k="computed" />every score, on all {ROWS.length} chunks.</>}>
      <div style={{ display: 'grid', gap: 10 }}>
        <Bubble dark>{LEO}</Bubble>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, alignItems: 'start' }}>
          {MEASURES.map((m, i) => {
            const top = ROWS.map((r, j) => ({ r, s: m.score(LEO_V, vecs[j]!) })).sort((a, b) => (m.high ? b.s - a.s : a.s - b.s)).slice(0, 3);
            const right = top[0]!.r.id === LEAVE_ROW.id;
            return (
              <div key={m.name} className={`card ${at === i ? 'on' : ''}`} style={{ display: 'grid', gap: 8, opacity: at >= i ? 1 : 0.15, transition: 'opacity .3s' }}>
                <span className="tag">{m.name} · {m.high ? 'highest' : 'lowest'} wins</span>
                {top.map(({ r, s }, n) => (
                  <div key={r.id} style={{ display: 'grid', gridTemplateColumns: '14px minmax(0, 1fr) auto', gap: 8, alignItems: 'baseline', fontSize: 12.5 }}>
                    <span className="mono">{n + 1}</span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: n ? 400 : 600 }} title={r.heading}>{where(r.heading)}</span>
                      <span className="muted" style={{ fontSize: 11 }}>{len(r)} characters</span>
                    </span>
                    <span className="mono">{m.fmt(s)}</span>
                  </div>
                ))}
                <span style={{ fontSize: 13, fontWeight: 600 }}>{right ? '✓ the leave page' : '✗ not the leave page'}</span>
              </div>
            );
          })}
        </div>
      </div>
    </Walk>
  );
}

// ================================================================ ④ Answer: the prompt as blocks, and what each rule stops
const RULES = [
  { id: 'only', text: 'only use the sources' },
  { id: 'cite', text: 'cite [n] after each fact' },
  { id: 'idk', text: 'else say “I don\'t know”' },
] as const;
type RuleId = (typeof RULES)[number]['id'];
const DOG = 'Can I bring my dog to the office?';
/** ILLUSTRATION: what a model typically writes with and without each rule. */
function answerFor(q: 'leave' | 'dog', on: Record<RuleId, boolean>): { text: string; bad?: string } {
  if (q === 'leave') {
    if (!on.only) return { text: 'Most companies give 20 days. At Simform it is 25 [1].', bad: '“20 days” isn\'t from Simform' };
    if (!on.cite) return { text: 'Full-time staff get 25 days a year.', bad: 'right, but nobody can check it' };
    return { text: ANSWER };
  }
  if (!on.idk) return { text: 'Yes, dogs are welcome on Fridays.', bad: 'made up' };
  if (!on.only) return { text: 'Many offices allow dogs; ask your manager.', bad: 'generic, not Simform\'s policy' };
  return { text: 'I don\'t know based on the documents.' };
}

export function PromptBlocks() {
  const [at, setAt] = useState(0);
  const [on, setOn] = useState<Record<RuleId, boolean>>({ only: true, cite: true, idk: true });
  const [q, setQ] = useState<'leave' | 'dog'>('leave');
  useEffect(() => { setOn({ only: true, cite: true, idk: true }); setQ(at === 2 ? 'dog' : 'leave'); }, [at]);
  const asked = q === 'leave' ? QUESTION : DOG, found = useMemo(() => search(asked), [asked]), five = found.hits.slice(0, 5);
  const a = answerFor(q, on), size = tokens(SYSTEM + buildPrompt(asked, five.map(h => ({ title: '', heading: h.r.heading, content: h.r.text }))));
  const say = [
    <>The prompt: <b>rules</b> + <b>5 sources</b> + the <b>question</b>. The LLM sees only this.</>,
    <>It answers from source <b>[1]</b>, and says so.</>,
    <>Nothing about dogs? It says <b>“I don't know”</b>.</>,
    <><b>Switch a rule off.</b> See what breaks.</>,
  ];
  const strip = (children: ReactNode, opts: { tint?: boolean; strong?: boolean; title?: string } = {}) =>
    <div title={opts.title} style={{ padding: '5px 9px', borderRadius: 6, fontSize: 12, background: opts.tint ? 'var(--muted)' : 'transparent', border: `${opts.strong ? 2 : 1}px solid ${opts.strong ? 'var(--foreground)' : 'var(--border-strong)'}`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{children}</div>;
  const cites = a.text.split(/(\[\d\])/).map((p, i) => (/^\[\d\]$/.test(p) ? <b key={i} style={{ textDecoration: 'underline' }}>{p}</b> : p));
  return (
    <Walk say={say} at={at} onAt={setAt}
      controls={at === 3 && <Seg value={q} onChange={setQ} options={[['leave', 'vacation days'], ['dog', 'dog']]} />}
      kinds={<><Kind k="computed" />the 5 sources and the prompt size. <Kind k="illustration" />the answers. Playground → 4 asks the real model.</>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) 40px minmax(0, 1fr)', gap: 10, alignItems: 'center' }}>
        <div style={{ display: 'grid', gap: 5, padding: 10, borderRadius: 10, border: '1px solid var(--foreground)' }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}><b>PROMPT</b><span className="mono muted">~{size} tokens</span></span>
          {strip(<span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}><b>Rules</b>{RULES.map(r => at === 3
            ? <label key={r.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', cursor: 'pointer', textDecoration: on[r.id] ? 'none' : 'line-through' }}><input type="checkbox" checked={on[r.id]} onChange={e => setOn({ ...on, [r.id]: e.target.checked })} />{r.text}</label>
            : <span key={r.id}>{r.text}</span>)}</span>, { tint: true })}
          {five.map((h, j) => <div key={h.r.id}>{strip(<><b>[{j + 1}]</b> {where(h.r.heading)} <span className="muted">· {h.s.toFixed(2)}</span></>, { strong: at === 1 && j === 0, title: h.r.text })}</div>)}
          {strip(<><b>Question</b> {asked}</>, { tint: true })}
        </div>
        <div style={{ textAlign: 'center', fontSize: 11, fontWeight: 700 }}>LLM<div style={{ fontSize: 22 }}>→</div></div>
        <div style={{ display: 'grid', gap: 10, opacity: at === 0 ? 0.2 : 1, transition: 'opacity .3s' }}>
          <Bubble dark>{cites}</Bubble>
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>{a.bad ? `✗ ${a.bad}` : q === 'leave' ? `✓ [1] = ${where(five[0]!.r.heading)}` : '✓ honest'}</span>
        </div>
      </div>
    </Walk>
  );
}
