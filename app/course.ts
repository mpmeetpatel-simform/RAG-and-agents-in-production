// Reads the course straight from the modules/ folders: README.md is the lesson, NN-*.ts files are the steps.
// Nothing about lessons is hard-coded in the app; edit a README and the app shows it.
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { marked } from 'marked';
import { dirname, join, resolve } from 'node:path';
import { highlight, type Lang } from './web/highlight.ts';

export const ROOT = join(import.meta.dirname, '..');
const MODULES = join(ROOT, 'modules');

export const PHASES = [
  { n: 0, name: 'Foundations', desc: 'Vectors, what an LLM is, and why it needs RAG' },
  { n: 1, name: 'SimAI v1', desc: 'Basic RAG over HR’s files: read, cut, find, answer with sources' },
  { n: 2, name: 'Scale', desc: 'SimAI for the whole company: thousands of files, indexed in the background' },
  { n: 3, name: 'Access', desc: 'SimAI v3: answers only from what the person asking may see' },
  { n: 4, name: 'Agents', desc: 'SimAI v4–v5: an LLM that picks its own searches, and the code around it that keeps it honest' },
];
// Which phase each chapter belongs to (index 0 = chapter 1).
const PHASE_OF = [0, 0, 1, 2, 3, 4, 4];

// input: what the script reads from the command line, with its default (shown as a labelled box).
// manual: why this step waits for a press of Run (slow, or it changes data). Other steps run as soon as they're opened.
export type Step = { file: string; title: string; why: string; kind: 'run' | 'read'; input?: { label: string; value: string }; manual?: string; uses: ('db' | 'queue')[] };
export type Part = { title: string; html: string };
export type Module = {
  n: number; folder: string; phase: number; title: string; lede: string;
  /** The cover's own heading (a `### ` line before the first section): the chapter's problem. The title then sits above it. */
  heading?: string;
  intro: string; parts: Part[]; next: string | null; steps: Step[];
};

/** Markdown → HTML with marked (GitHub-flavoured: tables and all), plus three course conventions:
 *  > quote      → a tinted note (the everyday example)
 *  ```flow      → a diagram: A | *B | C  (* = the part this module is about)
 *  ```viz        → an interactive visual from app/web/viz/: the block holds its name (and an optional argument),
 *                   e.g. ```viz⏎cosine⏎```
 *  tables       → framed like the rest of the app */
const html = (md: string) => marked.parse(md, { async: false });

export function toHtml(md: string): string {
  return html(md)
    .replace(/<pre><code class="language-viz">\s*([\w-]+)\s*([\w-]*)\s*<\/code><\/pre>/g, (_, name: string, arg: string) => `<div data-viz="${name}" data-arg="${arg}"></div>`)
    .replace(/<pre><code class="language-flow">([\s\S]*?)<\/code><\/pre>/g, (_, body: string) =>
      `<div class="frame"><div class="diagram">${body.trim().split(/\s*\|\s*/).map(n =>
        `<div class="node${n.startsWith('*') ? ' focus' : ''}">${n.replace(/^\*/, '')}</div>`).join('<span class="arrow">→</span>')}</div></div>`)
    .replace(/<pre><code class="language-(sql|json|ts)">([\s\S]*?)<\/code><\/pre>/g, (_, lang: Lang, body: string) =>
      `<pre><code>${highlight(body.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'), lang)}</code></pre>`)
    .replace(/<pre>/g, '<pre class="term">')
    .replace(/<blockquote>\s*/g, '<div class="note">').replace(/\s*<\/blockquote>/g, '</div>')
    .replace(/<table>/g, '<div class="frame"><table>').replace(/<\/table>/g, '</table></div>');
}

function parseReadme(md: string) {
  const [head = '', ...sections] = md.split(/^## /m);
  const title = head.match(/^# (.+)$/m)?.[1]?.trim() ?? '';
  const lede = head.match(/^> (.+)$/m)?.[1]?.trim() ?? '';
  const heading = head.match(/^### (.+)$/m)?.[1]?.trim();
  const intro = head.replace(/^# .+$/m, '').replace(/^> .+$/m, '').replace(/^### .+$/m, '').trim();
  const all = sections.map(s => { const [first = '', ...rest] = s.split('\n'); return { title: first.trim(), body: rest.join('\n').trim() }; });
  const nextPart = all.find(p => /next problem/i.test(p.title));
  return {
    title, heading, lede: html(lede).replace(/^<p>|<\/p>\s*$/g, ''), intro: toHtml(intro),
    // The next problem is the chapter's last slide too: the story's hook into the next chapter.
    parts: all.map(p => ({ title: p.title, html: toHtml(p.body) })),
    next: nextPart ? html(nextPart.body.replace(/```viz[\s\S]*?```/g, '').trim()).replace(/^<p>|<\/p>\s*$/g, '') : null,
  };
}

/** The first two comment lines of a step file are its title and its "why". A `// @manual reason` line holds it until Run is pressed. */
async function readStep(folder: string, file: string): Promise<Step> {
  const text = await readFile(join(MODULES, folder, file), 'utf8'), lines = text.split('\n');
  if (file.endsWith('.md')) return { file, title: lines[0]!.replace(/^#+\s*/, ''), why: lines.find((l, i) => i > 0 && l.trim()) ?? '', kind: 'read', uses: [] };
  const comments = lines.filter(l => /^(\/\/|--)\s?/.test(l) && !/^\/\/ @/.test(l)).map(l => l.replace(/^(\/\/|--)\s?/, ''));
  const manual = text.match(/^\/\/ @manual (.+)$/m)?.[1];
  // The script's own argument and its default, e.g. const question = process.argv.slice(2).join(' ') || 'How many…'
  const arg = text.match(/const (\w+) = .*?process\.argv(?:\[2\]|\.slice\(2\)\.join\(' '\))\s*(?:\?\?|\|\|)\s*'?([^'\)\n]+)'?/);
  const input = arg ? { label: ({ question: 'Your question', limit: 'How many questions', count: 'How many files' } as Record<string, string>)[arg[1]!] ?? 'File', value: arg[2]! } : undefined;
  return { file, title: comments[0] ?? file, why: comments[1] ?? '', kind: file.endsWith('.ts') ? 'run' : 'read', input, manual,
    // Postgres arrives after chapter 4 (Qdrant and Redis until then): before that, the shared code that could reach it is never called.
    uses: [...await usesOf(join(MODULES, folder, file))].filter(u => u !== 'db' || Number(folder.slice(0, 2)) > 4) };
}

/** Does a file reach Postgres or the queues, directly or through the shared lib/ code it imports? */
async function usesOf(path: string, seen = new Set<string>()): Promise<Set<'db' | 'queue'>> {
  const out = new Set<'db' | 'queue'>();
  if (seen.has(path)) return out;
  seen.add(path);
  if (path.endsWith('/lib/db.ts')) out.add('db');
  if (path.endsWith('/lib/queue.ts')) out.add('queue');
  const text = await readFile(path, 'utf8').catch(() => '');
  for (const m of text.matchAll(/from '(\.\.?\/[^']+\.ts)'/g)) for (const u of await usesOf(resolve(dirname(path), m[1]!), seen)) out.add(u);
  return out;
}

export async function listFolders(): Promise<string[]> {
  return (await readdir(MODULES)).filter(f => /^\d\d-/.test(f)).sort();
}

export async function readModule(folder: string): Promise<Module> {
  const n = Number(folder.slice(0, 2)) - 1; // chapters are numbered from 1 on screen, from 0 in the app
  const files = (await readdir(join(MODULES, folder))).filter(f => /^\d\d-.+\.(ts|sql|md)$/.test(f)).sort();
  const readme = join(MODULES, folder, 'README.md');
  const fallback = folder.slice(3).replace(/-/g, ' ');
  const lesson = existsSync(readme) ? parseReadme(await readFile(readme, 'utf8'))
    : { title: fallback[0]!.toUpperCase() + fallback.slice(1), lede: '', intro: '<p>This module is still being written.</p>', parts: [], next: null };
  return { n, folder, phase: PHASE_OF[n] ?? PHASES.length - 1, ...lesson, steps: await Promise.all(files.map(f => readStep(folder, f))) };
}

export const readCourse = async () => Promise.all((await listFolders()).map(readModule));

/** Only files that are listed as steps can be run or read: no paths from the browser go to the shell. */
export async function stepPath(folder: string, file: string): Promise<string | null> {
  if (!(await listFolders()).includes(folder)) return null;
  const m = await readModule(folder);
  return m.steps.some(s => s.file === file) ? join(MODULES, folder, file) : null;
}
