// SimAI, the assistant the course builds (STORY.md). Its card closes every chapter: what SimAI can do so far
// (```viz simai 2``` = after chapter 2).

const ABILITIES: [chapter: number, what: string, how: string][] = [
  [1, 'Turn words into numbers', 'vectors, and cosine to compare them'],
  [2, 'Write a reply, and know when it’s guessing', 'an LLM: one likely word at a time, from what it read, only so much at once'],
  [3, 'Answer from Simform’s files, with sources', 'read → cut → find by meaning (cosine) → answer'],
  [4, 'Take in every file, every change', 'a job queue in Redis (BullMQ), workers, retries, a failed list; each file stored once, as it is now'],
  [5, 'Answer only from what you may see', 'a list on every file; search only what you may open; the database checks too'],
  [6, 'Look things up step by step', 'an agent: the LLM picks each search, as the person asking, until it can answer'],
  [7, 'Say “I can’t check” instead of guessing', 'a harness: tools tried twice, every answer checked against what came back, today’s date last so the cache holds'],
];
const STATUS = ['', 'not built yet', 'v0: a pilot that went wrong', 'v1: live in #ask-hr', 'v2: live for the whole company', 'v3: back on, for everyone', 'v4: answers that need several lookups', 'v5: the same agent, with a harness'];

const Dot = ({ on }: { on: boolean }) =>
  <i style={{ width: 8, height: 8, borderRadius: 8, flex: 'none', background: on ? 'var(--success)' : 'transparent', border: on ? 0 : '1px solid var(--border-strong)' }} />;

/** SimAI's build card: every ability so far, with the ones this chapter added marked “new”. */
export function SimAICard({ arg }: { arg?: string }) {
  const ch = Number(arg ?? 1);
  return (
    <div className="figure">
      <div className="stage" style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 17 }}>SimAI</b>
          <span className="muted" style={{ fontSize: 13 }}>{STATUS[ch]}</span>
          <span className="mono muted" style={{ fontSize: 12, marginLeft: 'auto' }}>after chapter {ch}</span>
        </div>
        <div style={{ display: 'grid', gap: 2 }}>
          {ABILITIES.map(([c, what, how]) => {
            const has = c <= ch;
            return (
              <div key={c} style={{ display: 'grid', gridTemplateColumns: '14px 1fr auto', alignItems: 'center', gap: 10, padding: '7px 0', borderTop: c > 1 ? '1px solid var(--border)' : 0, opacity: has ? 1 : 0.45 }}>
                <Dot on={has} />
                <span style={{ fontSize: 14 }}>{what}<span className="muted" style={{ fontSize: 12.5 }}> · {has ? how : `chapter ${c}`}</span></span>
                {c === ch ? <span className="tag">new</span> : <span />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
