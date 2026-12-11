// Every lesson visual by name. A lesson uses one with a ```viz name``` block in its README.
import type { ComponentType } from 'react';
import { MatchLetters, VectorBasics, VectorSpace, WordIds, WordScores } from './vectors.tsx';
import { Inside, LeaveContext, LlmLoop, NotASearch, TinyModel } from './inside.tsx';
import { Cutoff, Needs, OpenBook, Stateless, WindowViz } from './limits.tsx';
import { Measures, SearchAll, TextVector } from './meaning.tsx';
import { CutPage, FindNearest, PromptBlocks, RagFlow, ReadFiles } from './basicrag.tsx';

export const VIZ: Record<string, ComponentType<{ arg?: string }>> = {
  // 01 Vectors: the basics
  'match-letters': MatchLetters, 'word-ids': WordIds, 'vector-basics': VectorBasics, 'word-scores': WordScores, 'vector-space': VectorSpace,
  // 02 How an LLM works
  'llm-loop': LlmLoop, inside: Inside, 'leave-context': LeaveContext, 'not-a-search': NotASearch, 'tiny-model': TinyModel,
  // 03 Where it falls short, and the fix
  stateless: Stateless, window: WindowViz, cutoff: Cutoff, needs: Needs, 'open-book': OpenBook,
  // 04 Search by meaning
  'text-vector': TextVector, measures: Measures, 'search-all': SearchAll,
  // 05 Basic RAG
  'rag-flow': RagFlow, 'read-files': ReadFiles, 'cut-page': CutPage, 'find-nearest': FindNearest, 'prompt-blocks': PromptBlocks,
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
