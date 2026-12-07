import { expect, test } from 'bun:test';
import { parseHtml, parseMarkdown, parseSheet } from '../../lib/parse.ts';
import * as XLSX from 'xlsx';

test('markdown: headings become the heading path', () => {
  const { title, blocks } = parseMarkdown('# Travel\n\n## Trains\nTake the train under 500 km.\n');
  expect(title).toBe('Travel');
  expect(blocks[0]).toMatchObject({ text: 'Take the train under 500 km.', heading: ['Travel', 'Trains'] });
});
test('html: menus, cookie banners and footers are dropped', async () => {
  const { blocks } = await parseHtml('<nav>Home | HR</nav><div class="cookie-banner">We use cookies</div><main><h1>IT</h1><h2>Passwords</h2><p>At least 14 characters.</p></main><footer>© 2026</footer>');
  const text = blocks.map(b => b.text).join(' ');
  expect(text).toContain('At least 14 characters.');
  expect(text).not.toMatch(/cookies|Home|©/);
});
test('sheets: every row is written with its column names', () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Benefit', 'Amount'], ['Gym', '€40 per month']]), 'Sheet1');
  const bytes = new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx' }));
  expect(parseSheet(bytes, 'Benefits').blocks[0]!.text).toBe('Benefit: Gym | Amount: €40 per month');
});
