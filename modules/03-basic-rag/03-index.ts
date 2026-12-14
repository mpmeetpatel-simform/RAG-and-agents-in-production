// ③ Embed and store in Qdrant
// Read, cut and embed every one of Simform's files, and store each chunk's vector in Qdrant.
// Run it twice: the second time, unchanged files are skipped. (The playground's “Index them” button does the same.)
//
// Needs: the Embedder and Qdrant, started on the app's Setup page. Docling too, for the scanned overtime PDF.
// @manual Takes a few minutes: reads, cuts and embeds every file.
import * as qdrant from '../../lib/qdrant.ts';
import { doclingUp, indexAll } from '../../lib/rag.ts';

const ocr = await doclingUp();
console.log(ocr ? 'Docling is up: the scanned PDF will be read with OCR.\n' : 'Docling is off: the scanned PDF will be skipped.\n');

const started = performance.now();
const results = await indexAll({ ocr, onFile: r => r.status !== 'skipped' && console.log(`${r.status.padEnd(6)} ${r.path.padEnd(44)} ${String(r.chunks).padStart(3)} chunks${r.warning ? `  ⚠ ${r.warning}` : ''}`) });
const n = (s: string) => results.filter(r => r.status === s).length;
console.log(`\n${n('added')} added, ${n('skipped')} unchanged, ${n('empty')} empty · ${((performance.now() - started) / 1000).toFixed(1)} s`);
console.log(`Qdrant now holds ${await qdrant.count()} chunks in the “${qdrant.COLLECTION}” collection. See them at ${qdrant.QDRANT_URL}/dashboard`);
