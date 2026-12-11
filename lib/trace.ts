// Tracing (chapter 10): write down every step of every question, so a bad answer can be explained later.
import { sql } from './db.ts';

export type Span = { name: string; ms: number; detail?: unknown; error?: string };

export async function createTraceTable() {
  await sql`create table if not exists traces (
    id bigserial primary key,
    question text not null,
    who text,                         -- tenant and groups, e.g. simform/hr
    spans jsonb not null,             -- [{ name: "search", ms: 412, detail: {...} }, …]
    total_ms int not null
  )`;
}

/** One question's trace. Wrap each step in `step()`, then `save()` at the end. */
export class Trace {
  spans: Span[] = [];
  private started = performance.now();
  question: string;
  who: string;
  constructor(question: string, who = '') {
    this.question = question;
    this.who = who;
  }

  /** Time one step and remember what it returned (via `describe`), or the error if it failed. */
  async step<T>(name: string, fn: () => Promise<T>, describe?: (result: T) => unknown): Promise<T> {
    const t = performance.now();
    try {
      const result = await fn();
      this.spans.push({ name, ms: performance.now() - t, detail: describe?.(result) });
      return result;
    } catch (e) {
      this.spans.push({ name, ms: performance.now() - t, error: (e as Error).message });
      throw e;
    }
  }

  get totalMs() { return performance.now() - this.started; }

  async save() {
    await createTraceTable();
    const [{ id }] = await sql`insert into traces (question, who, spans, total_ms)
      values (${this.question}, ${this.who}, ${JSON.stringify(this.spans)}::text::jsonb, ${Math.round(this.totalMs)}) returning id`;
    return id as number;
  }
}
