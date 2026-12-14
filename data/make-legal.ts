// Noor's upload (chapter 4): the 3,000 contracts Legal uploads at once. Generated, so the repo stays small;
// same seed = same files for every student. Like a real archive: 3 are broken PDFs (a cut-off export), and 30 are
// the same contract saved twice, under a second name (“contract-0099 (1).md”, byte for byte the same).
//   node data/make-legal.ts            writes data/large/simform/legal/contract-0001.md … contract-2970.html, and the 30 copies
// Steps call noorsUpload(), which writes the files the first time and returns their paths.
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const LARGE = join(import.meta.dirname, 'large');          // stored in Qdrant as simform/legal/…
export const LEGAL = join(LARGE, 'simform', 'legal');
export const TOTAL = 3000;
export const CONTRACTS = 2970;
/** The contracts that arrive broken: a PDF export cut off halfway. Parsing them fails, every time. */
export const BROKEN = [42, 1871, 2690];
/** The contracts saved twice: every 99th one also arrives as “… (1)”, with the same bytes. */
export const COPIED = Array.from({ length: TOTAL - CONTRACTS }, (_, i) => (i + 1) * 99);
const copyName = (name: string) => name.replace(/(\.\w+)$/, ' (1)$1');

let seed = 7;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;

const FIRST = ['North', 'Blue', 'Silver', 'Bright', 'Iron', 'Green', 'Clear', 'Red', 'Stone', 'High', 'Swift', 'Oak', 'Lake', 'Sun', 'Star'];
const SECOND = ['wind', 'harbor', 'field', 'path', 'bridge', 'gate', 'point', 'ridge', 'line', 'brook', 'leaf', 'peak', 'mark', 'wave', 'forge'];
const KIND = ['Logistics', 'Health', 'Retail', 'Bank', 'Energy', 'Media', 'Foods', 'Insurance', 'Labs', 'Travel', 'Telecom', 'Motors'];
const LAW = ['India', 'England and Wales', 'the State of New York', 'Germany', 'the Netherlands', 'Singapore'];
const TYPES = {
  'Non-Disclosure Agreement': [
    ['What is confidential', 'Anything either side shares about its products, clients, prices or plans, in writing or in a meeting.'],
    ['How long', 'The duty to keep it confidential lasts {years} years after the last disclosure.'],
  ],
  'Master Services Agreement': [
    ['Services', 'Simform builds and maintains software for {client} as described in each statement of work.'],
    ['Payment', 'Invoices are monthly and due within {days} days.'],
    ['Liability', 'Each side\'s total liability is capped at the fees paid in the last 12 months.'],
  ],
  'Statement of Work': [
    ['Scope', 'A {weeks}-week project: discovery, design, build and handover of the {project} platform.'],
    ['Team', 'One project manager, {devs} developers and one QA engineer.'],
    ['Acceptance', '{client} has 10 working days to accept each milestone.'],
  ],
  'Data Processing Agreement': [
    ['Personal data', 'Simform processes employee and customer records only on {client}\'s written instructions.'],
    ['Breaches', 'Simform tells {client} about a data breach within 48 hours.'],
    ['Sub-processors', 'Hosting is on the cloud provider named in annex 2. New sub-processors need 30 days\' notice.'],
  ],
  'Software Licence': [
    ['Licence', '{client} may use the licensed software for its own business, on up to {seats} seats.'],
    ['Updates', 'Updates and security fixes are included while the licence is paid.'],
  ],
  'Vendor Agreement': [
    ['Supplies', '{client} supplies laptops, docks and monitors to Simform\'s offices.'],
    ['Delivery', 'Orders arrive within {days} days. Late deliveries get a 2% discount per week.'],
  ],
} as const;

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k]!);

function contract(n: number): [name: string, body: string | Uint8Array] {
  const id = String(n).padStart(4, '0');
  if (BROKEN.includes(n)) // the start of a real PDF, then nothing: the export was cut off
    return [`contract-${id}.pdf`, new TextEncoder().encode(`%PDF-1.7\n%âã\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pa`)];
  const client = `${pick(FIRST)}${pick(SECOND)} ${pick(KIND)}`;
  const type = pick(Object.keys(TYPES)) as keyof typeof TYPES;
  const year = 2019 + Math.floor(rand() * 8), month = 1 + Math.floor(rand() * 12);
  const v = { client, years: String(2 + Math.floor(rand() * 4)), days: String(pick([15, 30, 45, 60])), weeks: String(pick([6, 8, 12, 16, 24])),
    devs: String(2 + Math.floor(rand() * 6)), seats: String(pick([25, 50, 100, 250])), project: pick(['booking', 'claims', 'loyalty', 'reporting', 'payments', 'fleet']) };
  const title = `${type}: Simform and ${client}`;
  const sections: [string, string][] = [
    ['Parties', `Simform Solutions and ${client}. Signed in ${year}-${String(month).padStart(2, '0')}.`],
    ...TYPES[type].map(([h, t]) => [h, fill(t, v)] as [string, string]),
    ['Term and notice', `Runs for ${pick([1, 2, 3])} years and renews each year. Either side may end it with ${pick([30, 60, 90])} days' written notice.`],
    ['Governing law', `The laws of ${pick(LAW)}.`],
  ];
  const format = rand();
  if (format < 0.6) return [`contract-${id}.md`, `# ${title}\n\n${sections.map(([h, t]) => `## ${h}\n${t}`).join('\n\n')}\n`];
  if (format < 0.85) return [`contract-${id}.html`, `<!doctype html><html><head><title>${title}</title></head><body><main><h1>${title}</h1>${sections.map(([h, t]) => `<h2>${h}</h2><p>${t}</p>`).join('')}</main></body></html>`];
  return [`contract-${id}.txt`, `# ${title}\n\n${sections.map(([h, t]) => `## ${h}\n${t}`).join('\n\n')}\n`];
}

/** Write all 3,000 files (again): 2,970 contracts and 30 copies. */
export async function makeLegal() {
  seed = 7;
  await rm(LEGAL, { recursive: true, force: true });
  await mkdir(LEGAL, { recursive: true });
  const files = Array.from({ length: CONTRACTS }, (_, i) => contract(i + 1));
  files.push(...COPIED.map(n => [copyName(files[n - 1]![0]), files[n - 1]![1]] as [string, string | Uint8Array]));
  await Promise.all(files.map(([name, body]) => writeFile(join(LEGAL, name), body)));
  return files.length;
}

/** Noor's upload: the paths of all 3,000 files, in order. Writes them the first time. */
export async function noorsUpload(): Promise<string[]> {
  const names = existsSync(LEGAL) ? await readdir(LEGAL) : [];
  if (names.length !== TOTAL || !names.some(n => n.includes(' (1)'))) await makeLegal(); // missing, or made before the copies
  const order = (f: string) => f.replace(' (1)', '~'); // a copy right after its original
  return (await readdir(LEGAL)).sort((a, b) => (order(a) < order(b) ? -1 : 1)).map(f => join(LEGAL, f));
}

if (import.meta.main) console.log(`Wrote ${await makeLegal()} files to data/large/simform/legal: ${CONTRACTS} contracts (${BROKEN.length} of them broken PDFs) and ${COPIED.length} copies.`);
