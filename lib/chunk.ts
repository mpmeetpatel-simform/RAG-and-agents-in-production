// Cut parsed documents into chunks. Chapter 5 compares these strategies.
import type { Block, Parsed } from './parse.ts';

export type Chunk = { text: string; heading: string; page?: number; context?: string };

/** Chapter 10: where the chunk sits in its document, e.g. "Team page: Legal › Rhythm". */
export const header = (title: string, heading: string) => (heading.startsWith(title) ? heading : `${title} › ${heading}`);

/** The text we embed. With context (chapter 10), the vector also knows which document and section the text is from. */
export const toEmbed = (c: Chunk) => (c.context ? `${c.context}\n\n${c.text}` : c.text);

/** Rough token count: about 4 characters per token for English. Chapter 2 checks this against the real tokenizer. */
export const tokens = (text: string) => Math.ceil(text.length / 4);

const words = (text: string) => text.split(/\s+/).filter(Boolean);

/** Strategy 1: every N tokens, with some overlap. Simple, but cuts sentences and sections in half. */
export function fixedSize(doc: Parsed, size = 200, overlap = 40): Chunk[] {
  const all = words(doc.blocks.map(b => b.text).join(' '));
  const perChunk = Math.round(size * 0.75), step = Math.max(1, perChunk - Math.round(overlap * 0.75)); // ~0.75 words per token
  const out: Chunk[] = [];
  for (let i = 0; i < all.length; i += step) {
    out.push({ text: all.slice(i, i + perChunk).join(' '), heading: doc.title });
    if (i + perChunk >= all.length) break;
  }
  return out;
}

/** Strategy 2: whole sentences, packed until the chunk is full. Never cuts a sentence. */
export function bySentences(doc: Parsed, size = 200): Chunk[] {
  const sentences = doc.blocks.flatMap(b => b.text.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) ?? []).map(s => s.trim());
  const out: Chunk[] = [];
  let current: string[] = [];
  for (const s of sentences) {
    if (current.length && tokens([...current, s].join(' ')) > size) { out.push({ text: current.join(' '), heading: doc.title }); current = []; }
    current.push(s);
  }
  if (current.length) out.push({ text: current.join(' '), heading: doc.title });
  return out;
}

/** Strategy 3 (the default): one chunk per section, using the document's own headings. Big sections are split by sentences. */
export function byHeadings(doc: Parsed, size = 300): Chunk[] {
  const sections = new Map<string, Block[]>();
  for (const b of doc.blocks) {
    const key = b.heading.join(' › ') || doc.title;
    sections.set(key, [...(sections.get(key) ?? []), b]);
  }
  const out: Chunk[] = [];
  for (const [heading, blocks] of sections) {
    const text = blocks.map(b => b.text).join('\n');
    const page = blocks[0]!.page;
    if (tokens(text) <= size) out.push({ text, heading, page });
    else for (const c of bySentences({ ...doc, blocks }, size)) out.push({ ...c, heading, page });
  }
  return out;
}

export const STRATEGIES = { fixedSize, bySentences, byHeadings };
export const chunk = byHeadings;
