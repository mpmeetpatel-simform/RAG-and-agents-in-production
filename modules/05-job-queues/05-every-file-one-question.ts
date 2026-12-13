// ⑤ Every file, one question
// A day of changes to two of Noor's contracts, through the real queue, worker, Redis and Qdrant.
// Each job only names a file; the worker looks at it and asks: have I seen this name? these bytes?
// Watch what gets embedded (the slow, costly part) and what Qdrant holds after each change.
// Same code as the Playground's chapter 5 tab: the files show up in its file table too (under cases/).
//
// Needs: Redis, the Embedder and Qdrant, started on the app's Setup page.
// @manual Embeds three small contracts (a few seconds).
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { noorsUpload } from '../../data/make-legal.ts';
import { embed } from '../../lib/ai.ts';
import {
  closeBackground, deleteFile, duplicateFile, editFile, fileList, FILES_DIR, finishedSince, indexQueue,
  startIndexWorkers, store, uploadFiles, type Synced,
} from '../../lib/background.ts';
import { waitUntilDone } from '../../lib/queue.ts';

try { await embed(['ping']); await store.exists(); } catch (e) { console.log((e as Error).message); process.exit(1); }

// Two of Noor's contracts, uploaded into a folder of their own (cases/), so this step can change them freely.
const [a, b] = (await noorsUpload()).filter(f => f.endsWith('.md')).slice(0, 2) as [string, string];
const A = `cases/${a.split('/').pop()}`;
const upload = () => uploadFiles([a, b], dirname(a), { into: 'cases' });

const worker = startIndexWorkers({ concurrency: 1 });
// Start clean: whatever an earlier run left under cases/ leaves SimAI first.
for (const path of (await fileList()).keys()) if (path.startsWith('cases/')) await deleteFile(path);
await waitUntilDone(indexQueue);

const SAY: Record<Synced['case'], string> = {
  new: 'name new, bytes new        → new file: embed it',
  version: 'name seen, bytes new       → new version: embed it, drop the old chunks',
  copy: 'name new, bytes seen       → a copy: no embedding',
  same: 'name seen, bytes seen      → nothing to do',
  deleted: 'file gone                  → drop the name',
  empty: 'no text found              → nothing to embed',
};
const seen = new Set<string>(); // every fingerprint this step has stored, to count their chunks
const short = (p: string) => p.replace('cases/', '');
async function event(what: string, act: () => Promise<unknown>) {
  const t0 = Date.now();
  await act();
  await waitUntilDone(indexQueue);
  const results = (await finishedSince(t0)).filter(r => r.path.startsWith('cases/')); // whichever worker ran them, the app's too
  for (const [p, h] of await fileList()) if (p.startsWith('cases/')) seen.add(h);
  console.log(`\n${what}`);
  console.log(`  jobs run: ${results.length}`);
  for (const r of results) {
    const extra = r.copyOf ? `  (same bytes as ${short(r.copyOf)})` : r.dropped === false ? '  (a copy still has the bytes: chunks kept)' : r.dropped ? '  (no file has the old bytes: chunks removed)' : '';
    console.log(`  ${short(r.path).padEnd(22)} ${SAY[r.case]} · embedded ${r.embedded}${extra}`);
  }
  const list = [...(await fileList())].filter(([p]) => p.startsWith('cases/')).map(([p, h]) => `${short(p)} → ${h.slice(0, 6)}`);
  const chunks = seen.size ? await store.count({ must: [{ key: 'hash', match: { any: [...seen] } }] }) : 0;
  console.log(`  SimAI's file list: ${list.join(', ') || '(empty)'}`);
  console.log(`  Qdrant, collection ${store.name}: ${chunks} chunks for these files`);
}

await event('09:00  Noor uploads two contracts and, unsure it worked, clicks Upload again at once: 4 uploads.', async () => {
  await upload(); await upload(); // the second pair is ignored while the first still waits
});
await event('10:00  She uploads the same two files again, an hour later.', upload);
await event(`11:00  Legal edits ${short(A)}: the notice period changes.`, async () => {
  const text = await readFile(join(FILES_DIR, A), 'utf8');
  await editFile(A, text.replace(/(\d+) days' written notice/, (_, d) => `${Number(d) * 2} days' written notice`));
});
let copy = '';
await event('12:00  Someone saves it again, under a second name.', async () => { copy = await duplicateFile(A); });
await event(`14:00  Noor deletes ${short(A)}.`, () => deleteFile(A));
const cite = await store.count({ must: [{ key: 'path', match: { value: copy } }] });
console.log(`  chunks that now cite “${short(copy)}”: ${cite} (an answer must never cite a deleted file)`);
await event('15:00  …and the copy.', () => deleteFile(copy));

console.log('\nEmbedded only when the bytes were new. Every change reached Qdrant: nothing stale, nothing twice.');
await worker.close();
await closeBackground();
process.exit(0);
