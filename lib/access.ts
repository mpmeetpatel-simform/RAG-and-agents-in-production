// Chapter 5: who may see what. Two short lists in data/access/, kept outside data/docs/ so they are never indexed themselves.
//   people.csv  each person's keys. In production they come from the login (SSO), never from what someone types.
//   files.csv   who may open each file. In production: the drive's sharing settings.
//               The first line that matches a file wins. A file that matches no line is hidden from everyone.
// Read on every call, so an edit to either file counts at once.
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const DIR = join(import.meta.dirname, '..', 'data', 'access');
const DOCS = join(import.meta.dirname, '..', 'data', 'docs');
const FORMATS = ['.md', '.txt', '.html', '.docx', '.pdf', '.csv', '.xlsx']; // what lib/parse.ts reads
const rows = (file: string) => readFileSync(join(DIR, file), 'utf8').trim().split('\n').slice(1).map(l => l.split(','));

export type Person = { id: string; name: string; team: string; keys: string[]; chapter: number };
export type Rule = { path: string; allowed: string[] };

/** Everyone the story has met by chapter `upTo` (people.csv's last column: the chapter they join the tests). Sam joins in 6, Arjun in 7. */
const everyone = (): Person[] => rows('people.csv').map(([id, name, team, keys, chapter]) => ({ id: id!, name: name!, team: team!, keys: keys!.split(' '), chapter: Number(chapter) }));
export const people = (upTo = 5): Person[] => everyone().filter(p => p.chapter <= upTo);
export const rules = (): Rule[] => rows('files.csv').map(([path, allowed]) => ({ path: path!, allowed: allowed!.split(' ') }));

/** A person's keys. null = logged out: no keys at all, so SimAI stops before it searches. */
export const keysOf = (id: string | null): string[] | null => everyone().find(p => p.id === id)?.keys ?? null;

/** A file's `allowed` list, from the first matching line (`simform/*` matches every file in simform/). No line: empty, so hidden. */
export function allowedFor(path: string): string[] {
  const rule = rules().find(r => (r.path.endsWith('*') ? path.startsWith(r.path.slice(0, -1)) : r.path === path));
  return rule?.allowed ?? [];
}

/** The one rule: the person and the file share at least one value. Returns that value (the key that opened it), or null. */
export const opens = (keys: string[], allowed: string[]) => allowed.find(a => keys.includes(a)) ?? null;
export const maySee = (keys: string[], allowed: string[]) => opens(keys, allowed) !== null;

/** A chapter's files, as paths under data/docs. Chapter 5: Simform's 60, plus the shared drive (Leo's payslip, IT's admin runbook).
 *  Chapter 6 adds Engineering's pages and PeopleHub's leave list; chapter 7, every department's leads. */
const DIRS: Record<number, string[]> = { 5: ['simform', 'drive'], 6: ['simform', 'drive', 'engineering', 'peoplehub'], 7: ['simform', 'drive', 'engineering', 'peoplehub', 'departments'] };
export const chapterFiles = (chapter = 5): string[] => DIRS[chapter]!.flatMap(dir =>
  readdirSync(join(DOCS, dir), { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && FORMATS.includes(extname(e.name)))
    .map(e => join(e.parentPath, e.name).slice(DOCS.length + 1)).sort());
