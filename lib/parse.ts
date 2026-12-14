// Turn any file into clean text blocks that remember where they came from.
// Built step by step in chapter 3; later modules just call parseFile().
import './env.ts';
import { readFile } from 'node:fs/promises';
import { extname, basename } from 'node:path';
import { Parser } from 'htmlparser2';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import * as XLSX from 'xlsx';

export type Block = { text: string; heading: string[]; page?: number };
export type Parsed = { path: string; title: string; blocks: Block[]; warning?: string };

// ---------- Markdown and plain text: "# Title", "## Section", paragraphs ----------
export function parseMarkdown(text: string): Omit<Parsed, 'path'> {
  let title = '', section = '';
  const blocks: Block[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('# ')) title = line.slice(2);
    else if (line.startsWith('## ')) section = line.slice(3);
    else blocks.push({ text: line.replace(/^[-*] /, ''), heading: [title, section].filter(Boolean) });
  }
  return { title, blocks };
}

// ---------- HTML: keep the article, drop menus, cookie banners and footers ----------
export async function parseHtml(html: string): Promise<Omit<Parsed, 'path'>> {
  let title = '', section = '', current: { tag: string; text: string } | null = null;
  const blocks: Block[] = [];
  const flush = () => {
    if (!current) return;
    const text = current.text.replace(/\s+/g, ' ').trim();
    if (text) {
      if (current.tag === 'h1') title = text;
      else if (current.tag === 'h2' || current.tag === 'h3') section = text;
      else blocks.push({ text, heading: [title, section].filter(Boolean) });
    }
    current = null;
  };
  // Only headings, paragraphs and list items inside <main> (or <article>) count. nav, aside, footer and banners are ignored.
  const KEEP = new Set(['h1', 'h2', 'h3', 'p', 'li']);
  const open: string[] = [];  // the elements we're inside right now, outermost first
  const kept: number[] = [];  // how deep each kept element that is still open sits
  const parser = new Parser({
    onopentag(tag) {
      if (KEEP.has(tag) && open.some(t => t === 'main' || t === 'article')) { flush(); current = { tag, text: '' }; kept.push(open.length); }
      open.push(tag);
    },
    ontext(text) { if (current) current.text += text; },
    onclosetag() {
      open.pop();
      if (kept.at(-1) === open.length) { kept.pop(); flush(); }
    },
  });
  parser.end(html);
  flush();
  return { title, blocks };
}

// ---------- Word: convert to HTML first, then reuse the HTML parser ----------
export async function parseDocx(bytes: Uint8Array) {
  const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
  return parseHtml(`<main>${value}</main>`);
}

// ---------- PDF: text per page, minus the repeated header/footer lines ----------
export async function parsePdf(bytes: Uint8Array): Promise<Omit<Parsed, 'path'> & { scanned: boolean }> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 }); // 0 = errors only, no pdf.js warnings
  const { text: pages } = await extractText(pdf, { mergePages: false });
  const blocks: Block[] = [];
  let title = '', section = '';
  pages.forEach((pageText, i) => {
    for (const raw of pageText.split('\n')) {
      const line = raw.trim();
      if (!line || /^Page \d+ of \d+$/.test(line) || line.startsWith('Simform ·')) continue; // running header/footer
      // PDFs don't say what is a heading. A short line without a full stop is probably one.
      const looksLikeHeading = line.length < 60 && !/[.:,]$/.test(line) && !/\d{2}:\d{2}/.test(line);
      if (looksLikeHeading && !title) title = line;
      else if (looksLikeHeading) section = line;
      else if (blocks.length && blocks.at(-1)!.page === i + 1 && !/[.!?]$/.test(blocks.at(-1)!.text)) blocks.at(-1)!.text += ' ' + line; // sentence wrapped onto the next line
      else blocks.push({ text: line, heading: [title, section].filter(Boolean), page: i + 1 });
    }
  });
  return { title, blocks, scanned: blocks.length === 0 };
}

// ---------- Scanned PDFs: no text inside, so ask Docling to read the image (OCR) ----------
export async function parseWithDocling(bytes: Uint8Array, filename: string) {
  const url = process.env.DOCLING_URL ?? 'http://localhost:5001';
  const form = new FormData();
  form.append('files', new Blob([new Uint8Array(bytes)]), filename);
  form.append('do_ocr', 'true');
  form.append('force_ocr', 'true');
  const res = await fetch(`${url}/v1/convert/file`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Docling answered ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { document: { md_content: string } };
  return parseMarkdown(json.document.md_content.replace(/^#+ /gm, m => (m.length > 3 ? '## ' : m)));
}

// ---------- Spreadsheets: one block per row, written as "Column: value" so it reads like a sentence ----------
export function parseSheet(bytes: Uint8Array, title: string, csv = false): Omit<Parsed, 'path'> {
  // raw: keep CSV values as written (otherwise "2026-04-27" becomes a date number)
  const wb = csv ? XLSX.read(new TextDecoder().decode(bytes), { type: 'string', raw: true }) : XLSX.read(bytes, { type: 'array' });
  const blocks: Block[] = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets[name]!, { header: 1 });
    const [header, ...body] = rows;
    for (const row of body) {
      if (!row.length) continue;
      blocks.push({ text: header!.map((h, i) => `${h}: ${row[i] ?? ''}`).join(' | '), heading: [title, name] });
    }
  }
  return { title, blocks };
}

const titleFromPath = (path: string) => basename(path, extname(path)).replace(/[-_]/g, ' ').replace(/^\w/, c => c.toUpperCase());

/** Parse any supported file. */
export async function parseFile(path: string, opts: { ocr?: boolean } = {}): Promise<Parsed> {
  const ext = extname(path).toLowerCase();
  let parsed: Omit<Parsed, 'path'> & { scanned?: boolean };
  if (ext === '.md' || ext === '.txt') parsed = parseMarkdown(await readFile(path, 'utf8'));
  else if (ext === '.html') parsed = await parseHtml(await readFile(path, 'utf8'));
  else if (ext === '.docx') parsed = await parseDocx(await readFile(path));
  else if (ext === '.pdf') {
    parsed = await parsePdf(await readFile(path));
    if (parsed.scanned && opts.ocr) parsed = await parseWithDocling(await readFile(path), basename(path));
    else if (parsed.scanned) parsed.warning = 'scanned PDF: no text found (needs OCR)';
  } else if (ext === '.csv' || ext === '.xlsx') parsed = parseSheet(await readFile(path), titleFromPath(path), ext === '.csv');
  else throw new Error(`Don't know how to read ${ext} files`);
  return { path, title: parsed.title || titleFromPath(path), blocks: parsed.blocks, warning: parsed.warning };
}

/** What a simple read gets, before any of the cleaning above: for showing what parsing fixes (chapter 3). */
export async function naiveRead(path: string): Promise<string> {
  const ext = extname(path).toLowerCase();
  if (ext === '.pdf') return (await extractText(await getDocumentProxy(new Uint8Array(await readFile(path))), { mergePages: true })).text;
  if (ext === '.html') return (await readFile(path, 'utf8')).replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n').replace(/&amp;/g, '&');
  if (ext === '.docx') return (await mammoth.extractRawText({ buffer: await readFile(path) })).value;
  if (ext === '.xlsx' || ext === '.csv') {
    const wb = XLSX.read(await readFile(path), { type: 'array' });
    return wb.SheetNames.map(n => XLSX.utils.sheet_to_csv(wb.Sheets[n]!)).join('\n');
  }
  return readFile(path, 'utf8');
}

export const SUPPORTED = ['.md', '.txt', '.html', '.docx', '.pdf', '.csv', '.xlsx'];
