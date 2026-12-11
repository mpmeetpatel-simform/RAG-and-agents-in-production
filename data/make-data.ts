// Builds the course documents from data/corpus.ts:  node data/make-data.ts
// The files are already in the repo, so you only need this if you change corpus.ts.
import { mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { Document, HeadingLevel, Packer, Paragraph } from 'docx';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as XLSX from 'xlsx';
import { SIMFORM, OTHERS, UPDATES, type Doc } from './corpus.ts';

type Block = { kind: 'h1' | 'h2' | 'p' | 'li'; text: string };
const blocks = (md: string): Block[] => md.trim().split('\n').filter(l => l.trim()).map(l =>
  l.startsWith('## ') ? { kind: 'h2', text: l.slice(3) } : l.startsWith('# ') ? { kind: 'h1', text: l.slice(2) }
  : l.startsWith('- ') ? { kind: 'li', text: l.slice(2) } : { kind: 'p', text: l.trim() });

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Real intranet pages come with menus, banners and footers. Parsing must remove them (module 02).
function html(doc: Doc) {
  const body = blocks(doc.md!).map(b => b.kind === 'li' ? `<ul><li>${esc(b.text)}</li></ul>` : `<${b.kind}>${esc(b.text)}</${b.kind}>`).join('\n      ');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(doc.title)} · Simform Intranet</title></head>
<body>
  <div class="cookie-banner">We use cookies to improve the intranet. <button>Accept all</button> <button>Settings</button></div>
  <nav><a href="/">Home</a> | <a href="/hr">HR</a> | <a href="/it">IT</a> | <a href="/news">News</a> | <a href="/people">People</a> | <a href="/search">Search</a></nav>
  <main>
    <article>
      ${body}
    </article>
  </main>
  <aside><h3>Popular pages</h3><a href="/canteen">Canteen menu</a> <a href="/parking">Parking</a> <a href="/benefits">Benefits</a></aside>
  <footer>© 2026 Simform · Intranet · Last updated by the Communications team · Report a problem with this page</footer>
</body></html>`;
}

async function docx(doc: Doc) {
  const children = blocks(doc.md!).map(b =>
    b.kind === 'h1' ? new Paragraph({ text: b.text, heading: HeadingLevel.HEADING_1 })
    : b.kind === 'h2' ? new Paragraph({ text: b.text, heading: HeadingLevel.HEADING_2 })
    : new Paragraph({ text: b.text, bullet: b.kind === 'li' ? { level: 0 } : undefined }));
  return Buffer.from(await Packer.toBuffer(new Document({ sections: [{ children }] })));
}

// Text PDFs with a running header and "Page 3 of 8" footer on every page, like real exports.
async function pdf(doc: Doc) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const [W, H, M] = [595, 842, 60];
  const pages = [pdfDoc.addPage([W, H])];
  let y = H - M - 20;
  const wrap = (text: string, f: typeof font, size: number) => {
    const words = text.split(' '), lines: string[] = [];
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (f.widthOfTextAtSize(next, size) > W - 2 * M) { lines.push(line); line = w; } else line = next;
    }
    return [...lines, line];
  };
  for (const b of blocks(doc.md!)) {
    const [f, size, gap] = b.kind === 'h1' ? [bold, 20, 18] : b.kind === 'h2' ? [bold, 13, 14] : [font, 11, 10];
    // keep each section on one page, so a short doc gives a short page; long docs spill onto more pages
    for (const line of wrap(b.kind === 'li' ? `• ${b.text}` : b.text, f, size)) {
      if (y < M + 30) { pages.push(pdfDoc.addPage([W, H])); y = H - M - 20; }
      pages.at(-1)!.drawText(line, { x: M, y, size, font: f });
      y -= size * 1.45;
    }
    y -= gap;
    if (b.kind === 'h2' && y < H / 2 && doc.md!.length > 2500) { pages.push(pdfDoc.addPage([W, H])); y = H - M - 20; }
  }
  pages.forEach((p, i) => {
    p.drawText(`Simform · ${doc.title}`, { x: M, y: H - 36, size: 8, font });
    p.drawText(`Page ${i + 1} of ${pages.length}`, { x: W - M - 50, y: 30, size: 8, font });
  });
  return Buffer.from(await pdfDoc.save());
}

// A "scanned" PDF: only a picture of the page, no text inside. Needs OCR (module 02).
async function scannedPdf(doc: Doc, out: string) {
  const tmp = join(import.meta.dirname, '.cache');
  await mkdir(tmp, { recursive: true });
  await writeFile(join(tmp, 'page.pdf'), await pdf(doc));
  execFileSync('sips', ['-s', 'format', 'png', '-s', 'formatOptions', '150', join(tmp, 'page.pdf'), '--out', join(tmp, 'page.png')], { stdio: 'ignore' }); // macOS renders the page to an image
  const image = await PDFDocument.create();
  const png = await image.embedPng(await readFile(join(tmp, 'page.png')));
  image.addPage([595, 842]).drawImage(png, { x: 0, y: 0, width: 595, height: 842 });
  await writeFile(out, await image.save());
}

const csv = (rows: Doc['rows']) => rows!.map(r => r.map(c => /[",]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n') + '\n';

async function write(doc: Doc, root: string) {
  const out = join(root, doc.path);
  await mkdir(dirname(out), { recursive: true });
  const ext = doc.path.split('.').pop();
  if (ext === 'md' || ext === 'txt') await writeFile(out, doc.md!.trim() + '\n');
  else if (ext === 'html') await writeFile(out, html(doc));
  else if (ext === 'docx') await writeFile(out, await docx(doc));
  else if (ext === 'pdf') doc.scanned ? await scannedPdf(doc, out) : await writeFile(out, await pdf(doc));
  else if (ext === 'csv') await writeFile(out, csv(doc.rows));
  else if (ext === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(doc.rows!), doc.title.slice(0, 31));
    await writeFile(out, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  } else throw new Error(`No writer for ${doc.path}`);
}

const docsDir = join(import.meta.dirname, 'docs'), updatesDir = join(import.meta.dirname, 'updates');
await rm(docsDir, { recursive: true, force: true });
await rm(updatesDir, { recursive: true, force: true });
for (const d of [...SIMFORM, ...OTHERS]) await write(d, docsDir);
for (const d of UPDATES) await write(d, updatesDir);

// Who may read what (module 10). Files not listed are readable by everyone in their company.
const permissions = Object.fromEntries([...SIMFORM, ...OTHERS].filter(d => d.groups).map(d => [d.path, d.groups]));
await writeFile(join(docsDir, 'permissions.json'), JSON.stringify(permissions, null, 2) + '\n');
await rm(join(import.meta.dirname, '.cache'), { recursive: true, force: true });

console.log(`wrote ${SIMFORM.length} Simform docs, ${OTHERS.length} Globex/Initech docs, ${UPDATES.length} update(s)`);
