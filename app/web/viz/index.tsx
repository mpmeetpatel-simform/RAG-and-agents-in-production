// Every lesson visual by name. A lesson uses one with a ```viz name``` block in its README.
import type { ComponentType } from 'react';
import { LaptopCosine, LaptopDistance, LaptopDot, LaptopShop, SimAIPick, TheGoal, VectorAnatomy, WhichOne, WordMap } from './vectors.tsx';
import { Cutoff, NextWord, OpenBook, WindowViz } from './llm.tsx';
import { SimAICard } from './simai.tsx';
import { CutPage, FindNearest, PromptBlocks, RagFlow, ReadFiles, WhyCosine } from './basicrag.tsx';
import { FileCases, NoorUpload } from './queue.tsx';
import { AgentCode, AgenticRag, SamsAgent, SamsQuestion, TheLoop, WebAgent } from './agents.tsx';
import { Cost, Errands, SubagentCode, TeamRun, TheTask } from './subagents.tsx';
import { Closing } from './closing.tsx';
import { ForgotFilter, Keycards, Leak, MeerasTest, OnePrompt, PostgresHow, QdrantHow, RlsHow } from './access.tsx';

export const VIZ: Record<string, ComponentType<{ arg?: string }>> = {
  // Every chapter: SimAI so far (```viz simai N```)
  simai: SimAICard,
  // 01 Vectors: how computers compare things
  'the-goal': TheGoal, 'vector-anatomy': VectorAnatomy, 'laptop-shop': LaptopShop, 'laptop-dot': LaptopDot, 'laptop-cosine': LaptopCosine, 'laptop-distance': LaptopDistance,
  'which-one': WhichOne, 'word-map': WordMap, 'simai-pick': SimAIPick,
  // 02 An LLM, and what it gets wrong
  'next-word': NextWord, cutoff: Cutoff, window: WindowViz, 'open-book': OpenBook,
  // 03 Basic RAG
  'rag-flow': RagFlow, 'read-files': ReadFiles, 'cut-page': CutPage, 'find-nearest': FindNearest, 'why-cosine': WhyCosine, 'prompt-blocks': PromptBlocks,
  // 04 Job queues
  'file-cases': FileCases, 'noor-upload': NoorUpload,
  // 05 Who can see what
  leak: Leak, 'one-prompt': OnePrompt, keycards: Keycards, 'forgot-filter': ForgotFilter, 'meeras-test': MeerasTest, 'qdrant-how': QdrantHow, 'postgres-how': PostgresHow, 'rls-how': RlsHow,
  // 06 Agents
  'sams-question': SamsQuestion, 'the-loop': TheLoop, 'web-agent': WebAgent, 'agentic-rag': AgenticRag, 'agent-code': AgentCode, 'sams-agent': SamsAgent,
  // 07 Subagents
  errands: Errands, 'subagent-code': SubagentCode, 'team-run': TeamRun, 'the-task': TheTask, cost: Cost,
  // The last slide: what comes after
  closing: Closing,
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
