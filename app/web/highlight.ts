// Code colouring for TypeScript, SQL and JSON: a small tokenizer, no library. Used by the step code, the code panel
// and the lessons' ```sql blocks. SQL inside sql`…` in TypeScript is coloured as SQL too.
export type Lang = 'ts' | 'sql' | 'json' | 'text';

const TS = new Set('import from export const let var function async await return if else for of in while new class type interface extends try catch finally throw typeof as default break continue switch case true false null undefined this void process'.split(' '));
const SQL = new Set('select from where and or not order by limit offset insert into values update set delete create table index if exists on using with as join left inner group having count distinct primary key references cascade alter add column drop unique policy enable row level security for to begin commit returning null default text int integer bigint serial bigserial vector halfvec jsonb timestamptz numeric conflict do nothing is in like case when then else end desc asc extension grant rename reindex any true false coalesce'.split(' '));

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
type Tok = [cls: string, text: string];

// One pass: comments, strings, numbers, words, anything else.
const RE = {
  ts: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|(\b\d[\d_.]*\b)|([A-Za-z_$][\w$]*)|([\s\S])/g,
  sql: /(--[^\n]*)|('(?:''|[^'])*')|(\b\d[\d_.]*\b)|([A-Za-z_$][\w$]*)|([\s\S])/g,
  json: /()("(?:\\.|[^"\\])*")|(-?\b\d[\d.eE+-]*\b)|(true|false|null)|([\s\S])/g,
};

function tokens(code: string, lang: Lang): Tok[] {
  if (lang === 'text') return [['', code]];
  const out: Tok[] = [];
  const words = lang === 'sql' ? SQL : TS;
  let prev = '';
  for (const m of code.matchAll(RE[lang])) {
    const [all, cm, str, num, word] = m;
    if (cm) out.push(['t-cm', all]);
    else if (str) {
      // sql`…` in TypeScript: colour the inside as SQL, keep ${…} plain.
      if (lang === 'ts' && str[0] === '`' && (prev === 'sql' || prev === 'unsafe')) {
        out.push(['t-str', '`']);
        for (const part of str.slice(1, -1).split(/(\$\{[^}]*\})/)) part.startsWith('${') ? out.push(['', part]) : out.push(...tokens(part, 'sql'));
        out.push(['t-str', '`']);
      } else out.push([lang === 'json' && /^\s*:/.test(code.slice(m.index! + all.length)) ? 't-ty' : 't-str', all]);
    } else if (num) out.push(['t-num', all]);
    else if (word) {
      const lower = lang === 'sql' ? word.toLowerCase() : word;
      const next = code.slice(m.index! + all.length).match(/^(\(|`)/);
      out.push([lang === 'json' ? 't-kw' : words.has(lower) ? 't-kw' : next ? 't-fn' : /^[A-Z]/.test(word) ? 't-ty' : '', all]);
    } else out.push(['', all]);
    if (word || str || num || /\S/.test(all)) prev = word ?? '';
  }
  return out;
}

/** HTML per line, so a caller can add line numbers. Spans that cross a line break are closed and reopened. */
export function highlightLines(code: string, lang: Lang): string[] {
  const lines: string[] = [''];
  for (const [cls, text] of tokens(code, lang)) text.split('\n').forEach((piece, i) => {
    if (i) lines.push('');
    if (piece) lines[lines.length - 1] += cls ? `<span class="${cls}">${esc(piece)}</span>` : esc(piece);
  });
  return lines;
}

export const highlight = (code: string, lang: Lang) => highlightLines(code, lang).join('\n');

export const langOf = (file: string): Lang => (/\.(ts|tsx|js)$/.test(file) ? 'ts' : /\.sql$/.test(file) ? 'sql' : /\.json$/.test(file) ? 'json' : 'text');
