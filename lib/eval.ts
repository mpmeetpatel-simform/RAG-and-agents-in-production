// The answer key (chapter 09): the same questions, run through every setup the course built.
//
//   node lib/eval.ts                 dense search (chapter 3)
//   node lib/eval.ts hybrid          chapter 8
//   node lib/eval.ts rerank          chapter 8
//   node lib/eval.ts rerank --judge  also generate answers and grade them with the LLM
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { answer, judge } from './answer.ts';
import { search, type Hit, type Mode } from './search.ts';

/** `also`: other sentences that count as correct, e.g. the same fact in a newer version of the document.
 *  Chapter 5: `as` = who is asking, `expect` = whether they may see the quote (found) or must not (hidden). */
export type Question = { q: string; answer: string; quote: string; also?: string[]; tenant: string; tags: string[]; as?: string; expect?: 'found' | 'hidden';
  /** Chapter 6: every sentence a full answer needs (the quote is the first). With expect 'hidden', none may reach the LLM. */
  chapter?: number; needs?: string[] };
export type Result = { question: Question; rank: number | null; ms: number; correct?: boolean };

const ROOT = join(import.meta.dirname, '..');

export async function loadQuestions(tenant: string | null = 'simform'): Promise<Question[]> {
  const lines = (await readFile(join(ROOT, 'data', 'questions.jsonl'), 'utf8')).trim().split('\n');
  // Rows asked as someone (chapter 5) are left out: chapter 5's own test runs them, as that person.
  return lines.map(l => JSON.parse(l) as Question).filter(q => (!tenant || q.tenant === tenant) && !q.as);
}

/** Chapter 5's rows: each one asked as a person, with what they may (found) or must not (hidden) get. */
export async function loadAccessQuestions(): Promise<Question[]> {
  const lines = (await readFile(join(ROOT, 'data', 'questions.jsonl'), 'utf8')).trim().split('\n');
  return lines.map(l => JSON.parse(l) as Question).filter(q => q.as && !q.chapter);
}

/** Chapter 6's rows: questions that need more than one search, each asked as someone. */
export async function loadAgentQuestions(): Promise<Question[]> {
  const lines = (await readFile(join(ROOT, 'data', 'questions.jsonl'), 'utf8')).trim().split('\n');
  return lines.map(l => JSON.parse(l) as Question).filter(q => q.chapter === 6);
}

const norm = (s: string) => s.toLowerCase().replace(/[“”"]/g, '"').replace(/\s+/g, ' ');
/** A result is right if it contains the quote. This works no matter how we chunk. */
export const isMatch = (text: string, quote: string) => norm(text).includes(norm(quote));

/** Where (0 = first) does the first result containing the quote appear? null = not found. */
export const rankOf = (texts: string[], quote: string | string[]) => {
  const quotes = [quote].flat(), i = texts.findIndex(t => quotes.some(q => isMatch(t, q)));
  return i < 0 ? null : i;
};

export type Metrics = { questions: number; hit1: number; recall5: number; recall10: number; mrr: number; correct?: number; p95ms: number };

export function metrics(results: Result[]): Metrics {
  const n = results.length, ranks = results.map(r => r.rank);
  const within = (k: number) => ranks.filter(r => r !== null && r < k).length / n;
  const ms = results.map(r => r.ms).sort((a, b) => a - b);
  const judged = results.filter(r => r.correct !== undefined);
  return {
    questions: n,
    hit1: within(1),
    recall5: within(5),
    recall10: within(10),
    mrr: ranks.reduce<number>((s, r) => s + (r !== null && r < 10 ? 1 / (r + 1) : 0), 0) / n,
    correct: judged.length ? judged.filter(r => r.correct).length / judged.length : undefined,
    p95ms: ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))] ?? 0,
  };
}

/** Run every question through `find` and measure. */
export async function evaluate(
  find: (question: Question) => Promise<{ content: string; title?: string; heading?: string; page?: number | null }[]>,
  opts: { questions?: Question[]; judge?: boolean; quiet?: boolean } = {},
): Promise<{ results: Result[]; metrics: Metrics }> {
  const questions = opts.questions ?? (await loadQuestions());
  const results: Result[] = [];
  for (const question of questions) {
    const started = performance.now();
    const hits = await find(question);
    const ms = performance.now() - started;
    const result: Result = { question, rank: rankOf(hits.map(h => h.content), [question.quote, ...(question.also ?? [])]), ms };
    if (opts.judge) {
      const given = await answer(question.q, hits.slice(0, 5).map(h => ({ title: h.title ?? '', heading: h.heading ?? '', page: h.page, content: h.content })));
      result.correct = await judge(question.q, question.answer, given);
    }
    results.push(result);
    if (!opts.quiet) process.stdout.write(result.rank === null ? '·' : result.rank < 5 ? '●' : '○');
  }
  if (!opts.quiet) process.stdout.write('\n');
  return { results, metrics: metrics(results) };
}

/** Print a run. `recallOnly`: just recall@5 (chapter 3, before hit@1, MRR and p95 are taught). */
export function printReport(name: string, { results, metrics: m }: { results: Result[]; metrics: Metrics }, { recallOnly = false } = {}) {
  console.log(`\n${name}: ${m.questions} questions`);
  console.log(`  recall@5  ${m.recall5.toFixed(2)}   (share of questions whose right chunk is in the top 5: what the LLM reads)`);
  if (!recallOnly) {
    console.log(`  hit@1     ${m.hit1.toFixed(2)}   (share whose right chunk is first)`);
    console.log(`  MRR       ${m.mrr.toFixed(2)}   (average of 1 / position: 1 = always first, 0.5 = usually second)`);
    console.log(`  recall@10 ${m.recall10.toFixed(2)}`);
    if (m.correct !== undefined) console.log(`  correct   ${m.correct.toFixed(2)}   (LLM judge)`);
    console.log(`  p95       ${Math.round(m.p95ms)} ms`);
  }
  const missed = results.filter(r => r.rank === null || r.rank >= 5);
  if (missed.length) {
    console.log(`\n  Not in the top 5 (${missed.length}):`);
    for (const r of missed.slice(0, 12)) console.log(`   ${r.rank === null ? '  -' : String(r.rank + 1).padStart(3)}  ${r.question.q}${r.question.tags.length ? `  [${r.question.tags.join(', ')}]` : ''}`);
  }
}

/** Add one row to SCOREBOARD.md so progress is visible over time. */
export async function addToScoreboard(module: string, setup: string, m: Metrics) {
  const file = join(ROOT, 'SCOREBOARD.md');
  let text = existsSync(file) ? await readFile(file, 'utf8') : `# Scoreboard\n\nThe same test questions after every change. Written by \`lib/eval.ts\`.\n\n| Date | Chapter | Setup | recall@5 | hit@1 | MRR | Correct | p95 |\n|---|---|---|---|---|---|---|---|\n`;
  const correct = m.correct === undefined ? '' : m.correct.toFixed(2);
  const row = `| ${new Date().toISOString().slice(0, 16).replace('T', ' ')} | ${module} | ${setup} | ${m.recall5.toFixed(2)} | ${m.hit1.toFixed(2)} | ${m.mrr.toFixed(2)} | ${correct} | ${Math.round(m.p95ms)} ms |`;
  // Running the same step again replaces its row instead of adding a copy.
  const same = (line: string) => line.split(' | ').slice(1, 3).join(' | ') === `${module} | ${setup}`;
  text = text.split('\n').filter(l => !same(l)).join('\n').trimEnd() + `\n${row}\n`;
  await writeFile(file, text);
}

// ----- CLI: node lib/eval.ts [dense|keyword|hybrid|rerank] [--judge] -----
if (import.meta.main) {
  const mode = (process.argv.find(a => ['dense', 'keyword', 'hybrid', 'rerank'].includes(a)) ?? 'dense') as Mode;
  const withJudge = process.argv.includes('--judge');
  const run = await evaluate(q => search(q.q, mode, { k: 10, tenant: q.tenant }) as Promise<Hit[]>, { judge: withJudge });
  printReport(mode, run);
  await addToScoreboard('eval', mode + (withJudge ? ' + judge' : ''), run.metrics);
  process.exit(0);
}
