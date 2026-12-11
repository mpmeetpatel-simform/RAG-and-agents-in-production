// Re-embed only what changed
// Change one section of the travel policy, ingest it, and count how many chunks actually went to the embedder.
// @manual Edits the travel policy and ingests it again.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DOCS, ingestFile } from '../../lib/ingest.ts';

const original = join(DOCS, 'simform', 'travel-policy.md');
const demoRoot = join(DOCS, '..', '.cache', 'demo');
const changed = join(demoRoot, 'simform', 'travel-policy.md');
const text = await readFile(original, 'utf8');
const edited = text.replace(/(## [^\n]+\n)([^\n]+)/, '$1$2 (Updated: book through the new travel portal, TravelHub.)');
await mkdir(dirname(changed), { recursive: true });
await writeFile(changed, edited);
console.log('Changed one section of travel-policy.md.\n');

let r = await ingestFile(changed, { root: demoRoot });
console.log(`Edited version:   ${r.chunks} chunks, ${r.embedded} embedded, ${r.chunks - (r.embedded ?? 0)} reused`);
r = await ingestFile(original);
console.log(`Back to original: ${r.chunks} chunks, ${r.embedded} embedded, ${r.chunks - (r.embedded ?? 0)} reused`);
console.log('\nOnly the changed section cost an embedding. lib/ingest.ts does this for every file now.');
process.exit(0);
