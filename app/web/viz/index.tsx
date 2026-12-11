// Every lesson visual by name. A lesson uses one with a ```viz name``` block in its README.
import type { ComponentType } from 'react';
import { Metrics } from './basics.tsx';
import { CutPage, FindNearest, PromptBlocks, RagFlow, ReadFiles } from './basicrag.tsx';
import { Measures, SearchAll, TextVector } from './meaning.tsx';
import { Anatomy, Chunker, FileToText } from './rag.tsx';
import { Pipeline } from './pipeline.tsx';
import { VectorDb, WatchQuery } from './store.tsx';
import { Cutoff, Needs, OpenBook, Stateless, WindowViz } from './limits.tsx';
import { BeforeLlm, Inside, LlmLoop, NotASearch, TinyModel, VectorSpace } from './inside.tsx';
import { AgentSteps, Cache, Injection, RateLimit, Trace } from './prod.tsx';
import { Assembly, Kitchen, Percentiles } from './scale.tsx';
import { ArchDiagram } from './arch.tsx';
import { Mmr } from './story.tsx';
import { QuestionTools, Rerank, Rrf, SmallBig, TornPage, WordWeights } from './search.tsx';
import { DbLive, DocVersions, QueuesLive, Stack } from './stack.tsx';
import { FilterFirst, Hnsw, Rls, VectorSize, Versions, WhoSees } from './world.tsx';

export const VIZ: Record<string, ComponentType<{ arg?: string }>> = {
  'before-llm': BeforeLlm, 'llm-loop': LlmLoop, inside: Inside, 'vector-space': VectorSpace, 'not-a-search': NotASearch, 'tiny-model': TinyModel,
  stateless: Stateless, window: WindowViz, needs: Needs, cutoff: Cutoff, 'open-book': OpenBook,
  pipeline: Pipeline, 'text-vector': TextVector, measures: Measures, 'search-all': SearchAll, metrics: Metrics,
  'rag-flow': RagFlow, 'read-files': ReadFiles, 'cut-page': CutPage, 'find-nearest': FindNearest, 'prompt-blocks': PromptBlocks,
  'file-to-text': FileToText, chunker: Chunker,
  'vector-db': VectorDb, 'watch-query': WatchQuery, anatomy: Anatomy,
  kitchen: Kitchen, assembly: Assembly, percentiles: Percentiles,
  hnsw: Hnsw, 'vector-size': VectorSize, 'filter-first': FilterFirst, rls: Rls, 'who-sees': WhoSees, versions: Versions,
  'word-weights': WordWeights, rrf: Rrf, rerank: Rerank, 'torn-page': TornPage, 'small-big': SmallBig, 'question-tools': QuestionTools,
  arch: ArchDiagram, mmr: Mmr,
  stack: Stack, db: DbLive, queues: QueuesLive, 'doc-versions': DocVersions,
  agent: AgentSteps, trace: Trace, cache: Cache, injection: Injection, 'rate-limit': RateLimit,
};
/** Lesson HTML with visuals in it: plain HTML around, a live component where each ```viz``` block was. */
export function splitViz(html: string): ({ html: string } | { viz: string; arg?: string })[] {
  const out: ({ html: string } | { viz: string; arg?: string })[] = [];
  let last = 0;
  for (const m of html.matchAll(/<div data-viz="([\w-]+)" data-arg="([\w-]*)"><\/div>/g)) {
    if (m.index! > last) out.push({ html: html.slice(last, m.index) });
    out.push({ viz: m[1]!, arg: m[2] || undefined });
    last = m.index! + m[0].length;
  }
  if (last < html.length) out.push({ html: html.slice(last) });
  return out;
}

export function Viz({ name, arg }: { name: string; arg?: string }) {
  const C = VIZ[name];
  return C ? <C arg={arg} /> : <div className="figure"><div className="stage muted">No visual called “{name}”.</div></div>;
}

/** A section in reading order: first its explanation (all text before the first visual), then each visual with
 *  the short note that follows it. Lessons and slides show one beat at a time: theory first, then play. */
export type Beat = { html: string; viz?: { viz: string; arg?: string }; after?: string };
export function beatsOf(html: string): Beat[] {
  const beats: Beat[] = [];
  let theory = '';
  for (const seg of splitViz(html)) {
    if ('viz' in seg) beats.push({ html: '', viz: seg, after: '' });
    else if (beats.length) beats[beats.length - 1]!.after += seg.html;
    else theory += seg.html;
  }
  // A visual explains the text before it, so they share one slide; text alone is a slide only when no visual follows.
  if (beats.length && theory.trim()) beats[0]!.html = theory;
  return beats.length ? beats : [{ html: theory }];
}
