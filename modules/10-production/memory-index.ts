// A small in-memory search over Acme's Markdown and text files (no database yet).
// Each non-empty line is one "passage". Vectors are cached in data/.cache so reruns are instant.
import { join } from 'node:path';
import { asQuery, embed } from '../../lib/ai.ts';
import { cosine } from '../../lib/math.ts';
import { listFiles, DOCS } from '../../lib/ingest.ts';

export type Passage = { file: string; content: string };

export async function loadPassages(): Promise<Passage[]> {
  const files = (await listFiles(join(DOCS, 'acme'))).filter(f => f.endsWith('.md') || f.endsWith('.txt'));
  const out: Passage[] = [];
  for (const file of files)
    for (const line of (await Bun.file(file).text()).split('\n'))
      if (line.trim() && !line.startsWith('#')) out.push({ file: file.slice(DOCS.length + 1), content: line.trim() });
  return out;
}

export async function memoryIndex() {
  const passages = await loadPassages();
  const cache = Bun.file(join(DOCS, '..', '.cache', 'memory-index.json'));
  let vectors: number[][];
  const cached = (await cache.exists()) ? await cache.json() : null;
  if (cached?.count === passages.length) vectors = cached.vectors;
  else { vectors = await embed(passages.map(p => p.content)); await Bun.write(cache, JSON.stringify({ count: passages.length, vectors })); }

  return {
    passages,
    async search(question: string, opts: { prefix?: boolean; k?: number } = {}) {
      const [q] = await embed([opts.prefix ? asQuery(question) : question]);
      return passages.map((p, i) => ({ ...p, score: cosine(q!, vectors[i]!) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, opts.k ?? 10);
    },
  };
}
